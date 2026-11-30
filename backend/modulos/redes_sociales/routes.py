import os
import json
import secrets
import uuid
from pathlib import Path
from urllib.parse import urlencode
from datetime import datetime, timedelta, timezone

import requests
from cryptography.fernet import Fernet, InvalidToken
from flask import (
    Blueprint, jsonify, request, session, redirect,
    send_from_directory
)
from werkzeug.utils import secure_filename

from database import db
from models import (
    CuentaSocial, PublicacionSocial, ConexionSocial,
    ArchivoPublicacion
)

CARPETA_PUBLICACIONES = (
    Path(__file__).resolve().parents[3]
    / "data"
    / "publicaciones_sociales"
)

EXTENSIONES_IMAGEN = {
    ".jpg", ".jpeg", ".png", ".webp", ".gif"
}

EXTENSIONES_VIDEO = {
    ".mp4", ".mov", ".webm"
}

MAX_ARCHIVOS_PUBLICACION = 10
MAX_IMAGEN_BYTES = 8 * 1024 * 1024
MAX_VIDEO_BYTES = 40 * 1024 * 1024
MAX_TOTAL_BYTES = 95 * 1024 * 1024


redes_bp = Blueprint(
    "redes_sociales",
    __name__,
    url_prefix="/api/redes-sociales"
)


PLATAFORMAS = {
    "Facebook",
    "Instagram",
    "YouTube",
    "TikTok",
    "X",
    "WhatsApp Business",
    "Pinterest",
    "LinkedIn"
}


def obtener_usuario():
    return session.get("usuario_id")


def respuesta_error(mensaje, codigo=400):
    return jsonify({
        "ok": False,
        "mensaje": mensaje
    }), codigo


@redes_bp.before_request
def verificar_sesion():

    if not obtener_usuario():
        return respuesta_error(
            "Debes iniciar sesión.",
            401
        )


@redes_bp.route("", methods=["GET"])
def obtener_resumen():

    cuentas = (
        CuentaSocial.query
        .filter_by(usuario_id=obtener_usuario())
        .order_by(CuentaSocial.plataforma)
        .all()
    )

    publicaciones = (
        PublicacionSocial.query
        .filter_by(usuario_id=obtener_usuario())
        .order_by(PublicacionSocial.creada_en.desc())
        .all()
    )

    return jsonify({
        "ok": True,
        "cuentas": [
            cuenta.to_dict()
            for cuenta in cuentas
        ],
        "publicaciones": [
            publicacion.to_dict()
            for publicacion in publicaciones
        ],
        "conexiones": [
            conexion.to_dict()
            for conexion in ConexionSocial.query
            .filter_by(usuario_id=obtener_usuario())
            .order_by(ConexionSocial.plataforma)
            .all()
        ],
        "nota": (
            "Las cuentas manuales y las conexiones autorizadas "
            "se administran por separado."
        )
    })


@redes_bp.route("/cuentas", methods=["POST"])
def crear_cuenta():

    datos = request.get_json(silent=True) or {}

    plataforma = str(
        datos.get("plataforma", "")
    ).strip()

    nombre = str(
        datos.get("nombre_cuenta", "")
    ).strip()

    identificador = str(
        datos.get("identificador", "")
    ).strip()

    try:
        seguidores = int(
            datos.get("seguidores", 0)
        )
    except (TypeError, ValueError):
        return respuesta_error(
            "El número de seguidores no es válido."
        )

    if plataforma not in PLATAFORMAS:
        return respuesta_error(
            "Selecciona una plataforma válida."
        )

    if not nombre or seguidores < 0:
        return respuesta_error(
            "Escribe el nombre de la cuenta y un número válido de seguidores."
        )

    cuenta = CuentaSocial(
        usuario_id=obtener_usuario(),
        plataforma=plataforma,
        nombre_cuenta=nombre,
        identificador=identificador or None,
        seguidores=seguidores,
        estado_conexion="Registro manual"
    )

    db.session.add(cuenta)
    db.session.commit()

    return jsonify({
        "ok": True,
        "cuenta": cuenta.to_dict()
    }), 201


@redes_bp.route(
    "/cuentas/<int:cuenta_id>",
    methods=["PATCH"]
)
def actualizar_cuenta(cuenta_id):

    cuenta = CuentaSocial.query.filter_by(
        id=cuenta_id,
        usuario_id=obtener_usuario()
    ).first()

    if not cuenta:
        return respuesta_error(
            "No se encontró la cuenta.",
            404
        )

    datos = request.get_json(silent=True) or {}

    if "seguidores" in datos:

        try:
            seguidores = int(datos["seguidores"])

            if seguidores < 0:
                raise ValueError()

            cuenta.seguidores = seguidores

        except (TypeError, ValueError):
            return respuesta_error(
                "Los seguidores deben ser cero o un número mayor."
            )

    if "nombre_cuenta" in datos:

        nombre = str(
            datos["nombre_cuenta"]
        ).strip()

        if nombre:
            cuenta.nombre_cuenta = nombre

    cuenta.actualizado_en = datetime.utcnow()

    db.session.commit()

    return jsonify({
        "ok": True,
        "cuenta": cuenta.to_dict()
    })


@redes_bp.route(
    "/cuentas/<int:cuenta_id>",
    methods=["DELETE"]
)
def eliminar_cuenta(cuenta_id):

    cuenta = CuentaSocial.query.filter_by(
        id=cuenta_id,
        usuario_id=obtener_usuario()
    ).first()

    if not cuenta:
        return respuesta_error(
            "No se encontró la cuenta.",
            404
        )

    db.session.delete(cuenta)
    db.session.commit()

    return jsonify({
        "ok": True,
        "mensaje": "Cuenta eliminada correctamente."
    })


@redes_bp.route(
    "/publicaciones",
    methods=["POST"]
)
def crear_publicacion():
    print(">>> SE EJECUTO crear_publicacion DE backend/modulos/redes_sociales/routes.py <<<", flush=True)

    if request.mimetype == "multipart/form-data":
        datos = request.form
    else:
        datos = request.get_json(silent=True) or {}

    plataforma = str(
        datos.get("plataforma", "")
    ).strip()

    contenido = str(
        datos.get("contenido", "")
    ).strip()

    print(
        "[DIAGNOSTICO PUBLICACION]",
        "mimetype:", request.mimetype,
        "plataforma:", repr(plataforma),
        "form:", request.form.to_dict(),
        "archivos:", len(request.files.getlist("archivos"))
    )

    if plataforma not in PLATAFORMAS:
        return respuesta_error(
            "Selecciona una plataforma válida."
        )

    if not contenido:
        return respuesta_error(
            "Escribe el contenido de la publicación."
        )

    if len(contenido) > 5000:
        return respuesta_error(
            "El contenido supera el máximo de 5000 caracteres."
        )

    archivos = [
        archivo for archivo in request.files.getlist("archivos")
        if archivo and archivo.filename
    ]

    if len(archivos) > MAX_ARCHIVOS_PUBLICACION:
        return respuesta_error(
            f"Puedes adjuntar como máximo {MAX_ARCHIVOS_PUBLICACION} archivos."
        )

    programada = None
    fecha = str(
        datos.get("programada_para", "")
    ).strip()

    if fecha:
        try:
            programada = datetime.fromisoformat(
                fecha.replace("Z", "+00:00")
            )
            if programada.tzinfo is not None:
                programada = programada.astimezone(
                    timezone.utc
                ).replace(tzinfo=None)
        except ValueError:
            return respuesta_error(
                "La fecha programada no es válida."
            )

    estado = "Programada" if programada else "Borrador"
    usuario_id = obtener_usuario()

    publicacion = PublicacionSocial(
        usuario_id=usuario_id,
        plataforma=plataforma,
        contenido=contenido,
        estado=estado,
        programada_para=programada
    )

    rutas_guardadas = []
    total_bytes = 0

    try:
        db.session.add(publicacion)
        db.session.flush()

        carpeta = (
            CARPETA_PUBLICACIONES
            / str(usuario_id)
            / str(publicacion.id)
        )
        carpeta.mkdir(parents=True, exist_ok=True)

        for archivo in archivos:
            nombre_original = secure_filename(
                archivo.filename or ""
            )

            extension = Path(nombre_original).suffix.lower()

            if not nombre_original:
                raise ValueError("Uno de los archivos tiene un nombre inválido.")

            if extension in EXTENSIONES_IMAGEN:
                tipo = "imagen"
                limite = MAX_IMAGEN_BYTES
                mime = {
                    ".jpg": "image/jpeg",
                    ".jpeg": "image/jpeg",
                    ".png": "image/png",
                    ".webp": "image/webp",
                    ".gif": "image/gif"
                }[extension]

            elif extension in EXTENSIONES_VIDEO:
                tipo = "video"
                limite = MAX_VIDEO_BYTES
                mime = {
                    ".mp4": "video/mp4",
                    ".mov": "video/quicktime",
                    ".webm": "video/webm"
                }[extension]

            else:
                raise ValueError(
                    f"Formato no permitido: {nombre_original}"
                )

            nombre_archivo = f"{uuid.uuid4().hex}{extension}"
            destino = carpeta / nombre_archivo

            archivo.save(destino)
            rutas_guardadas.append(destino)

            tamano = destino.stat().st_size

            if tamano == 0:
                raise ValueError(
                    f"El archivo {nombre_original} está vacío."
                )

            if tamano > limite:
                limite_mb = limite // (1024 * 1024)
                raise ValueError(
                    f"{nombre_original} supera el límite de {limite_mb} MB."
                )

            total_bytes += tamano

            if total_bytes > MAX_TOTAL_BYTES:
                raise ValueError(
                    "El conjunto de archivos supera el límite permitido."
                )

            ruta_relativa = (
                f"{usuario_id}/{publicacion.id}/{nombre_archivo}"
            )

            registro = ArchivoPublicacion(
                publicacion_id=publicacion.id,
                usuario_id=usuario_id,
                nombre_archivo=nombre_archivo,
                nombre_original=nombre_original,
                ruta_relativa=ruta_relativa,
                tipo_mime=mime,
                tipo=tipo
            )

            db.session.add(registro)

        db.session.commit()

    except ValueError as error:
        db.session.rollback()

        for ruta in rutas_guardadas:
            ruta.unlink(missing_ok=True)

        return respuesta_error(str(error))

    except Exception:
        db.session.rollback()

        for ruta in rutas_guardadas:
            ruta.unlink(missing_ok=True)

        raise

    return jsonify({
        "ok": True,
        "publicacion": publicacion.to_dict()
    }), 201


@redes_bp.route(
    "/publicaciones/<int:publicacion_id>",
    methods=["PATCH"]
)
def actualizar_publicacion(publicacion_id):

    usuario_id = obtener_usuario()

    publicacion = PublicacionSocial.query.filter_by(
        id=publicacion_id,
        usuario_id=usuario_id
    ).first()

    if not publicacion:
        return respuesta_error(
            "No se encontró la publicación.",
            404
        )

    datos = request.get_json(silent=True) or {}

    plataforma = str(
        datos.get("plataforma", publicacion.plataforma)
    ).strip()

    contenido = str(
        datos.get("contenido", publicacion.contenido)
    ).strip()

    if plataforma not in PLATAFORMAS:
        return respuesta_error(
            "Selecciona una plataforma válida."
        )

    if not contenido:
        return respuesta_error(
            "El contenido no puede estar vacío."
        )

    if len(contenido) > 5000:
        return respuesta_error(
            "El contenido supera el máximo de 5000 caracteres."
        )

    if "programada_para" in datos:
        fecha = str(datos.get("programada_para") or "").strip()

        if fecha:
            try:
                programada = datetime.fromisoformat(
                    fecha.replace("Z", "+00:00")
                )

                if programada.tzinfo is not None:
                    programada = programada.astimezone(
                        timezone.utc
                    ).replace(tzinfo=None)

            except ValueError:
                return respuesta_error(
                    "La fecha programada no es válida."
                )
        else:
            programada = None

        publicacion.programada_para = programada
        publicacion.estado = (
            "Programada" if programada else "Borrador"
        )

    publicacion.plataforma = plataforma
    publicacion.contenido = contenido

    db.session.commit()

    return jsonify({
        "ok": True,
        "mensaje": "Publicación actualizada correctamente.",
        "publicacion": publicacion.to_dict()
    })


@redes_bp.route(
    "/publicaciones/<int:publicacion_id>/archivos/<int:archivo_id>",
    methods=["GET"]
)
def obtener_archivo_publicacion(publicacion_id, archivo_id):

    usuario_id = obtener_usuario()

    publicacion = PublicacionSocial.query.filter_by(
        id=publicacion_id,
        usuario_id=usuario_id
    ).first()

    if not publicacion:
        return respuesta_error("No se encontró el archivo.", 404)

    archivo = ArchivoPublicacion.query.filter_by(
        id=archivo_id,
        publicacion_id=publicacion_id,
        usuario_id=usuario_id
    ).first()

    if not archivo:
        return respuesta_error("No se encontró el archivo.", 404)

    ruta = CARPETA_PUBLICACIONES / archivo.ruta_relativa

    if not ruta.is_file():
        return respuesta_error("El archivo ya no está disponible.", 404)

    return send_from_directory(
        str(ruta.parent),
        ruta.name,
        mimetype=archivo.tipo_mime,
        as_attachment=False,
        download_name=archivo.nombre_original
    )


@redes_bp.route(
    "/publicaciones/<int:publicacion_id>",
    methods=["DELETE"]
)
def eliminar_publicacion(publicacion_id):

    publicacion = PublicacionSocial.query.filter_by(
        id=publicacion_id,
        usuario_id=obtener_usuario()
    ).first()

    if not publicacion:
        return respuesta_error(
            "No se encontró la publicación.",
            404
        )

    archivos = ArchivoPublicacion.query.filter_by(
        publicacion_id=publicacion.id,
        usuario_id=obtener_usuario()
    ).all()

    rutas = [
        CARPETA_PUBLICACIONES / archivo.ruta_relativa
        for archivo in archivos
    ]

    for archivo in archivos:
        db.session.delete(archivo)

    db.session.delete(publicacion)
    db.session.commit()

    for ruta in rutas:
        ruta.unlink(missing_ok=True)

    return jsonify({
        "ok": True,
        "mensaje": "Publicación eliminada correctamente."
    })


# ============================================================
# CONEXIONES OAUTH CON FACEBOOK E INSTAGRAM
# ============================================================

def obtener_clave_cifrado():
    clave = os.environ.get("META_TOKEN_ENCRYPTION_KEY", "").strip()
    if not clave:
        raise RuntimeError("Falta configurar META_TOKEN_ENCRYPTION_KEY.")
    return Fernet(clave.encode())


def cifrar_token(token):
    return obtener_clave_cifrado().encrypt(
        token.encode("utf-8")
    ).decode("utf-8")


def obtener_redirect_uri(plataforma):
    variable = (
        "META_FACEBOOK_REDIRECT_URI"
        if plataforma == "facebook"
        else "META_INSTAGRAM_REDIRECT_URI"
    )
    valor = os.environ.get(variable, "").strip()
    if valor:
        return valor

    return (
        request.url_root.rstrip("/")
        + "/api/redes-sociales/oauth/"
        + plataforma
        + "/callback"
    )


def iniciar_estado_oauth(plataforma):
    estado = secrets.token_urlsafe(32)
    session["redes_oauth_" + plataforma] = estado
    session["redes_oauth_" + plataforma + "_creado"] = (
        datetime.utcnow().timestamp()
    )
    return estado


def validar_estado_oauth(plataforma):
    recibido = request.args.get("state", "")
    esperado = session.pop("redes_oauth_" + plataforma, None)
    creado = session.pop(
        "redes_oauth_" + plataforma + "_creado",
        0
    )

    if not esperado or not recibido or not secrets.compare_digest(
        esperado, recibido
    ):
        return False

    if datetime.utcnow().timestamp() - float(creado or 0) > 600:
        return False

    return True


def guardar_conexion(
    plataforma,
    cuenta_id,
    nombre,
    token,
    nombre_usuario=None,
    expira_en=None,
    metadatos=None
):
    if not cuenta_id or not token or not nombre:
        raise ValueError("La plataforma devolvió datos incompletos.")

    conexion = ConexionSocial.query.filter_by(
        usuario_id=obtener_usuario(),
        plataforma=plataforma,
        cuenta_externa_id=str(cuenta_id)
    ).first()

    if conexion is None:
        conexion = ConexionSocial(
            usuario_id=obtener_usuario(),
            plataforma=plataforma,
            cuenta_externa_id=str(cuenta_id),
            nombre_cuenta=str(nombre)[:180],
            token_cifrado=cifrar_token(token)
        )
        db.session.add(conexion)

    conexion.nombre_cuenta = str(nombre)[:180]
    conexion.nombre_usuario = (
        str(nombre_usuario)[:150] if nombre_usuario else None
    )
    conexion.token_cifrado = cifrar_token(token)
    conexion.token_expira_en = expira_en
    conexion.metadatos = json.dumps(
        metadatos or {},
        ensure_ascii=False
    )
    conexion.estado_conexion = "Conectada"
    conexion.actualizada_en = datetime.utcnow()


def finalizar_oauth(plataforma, mensaje):
    return redirect(
        "/modulos/redes-sociales.html?"
        + urlencode({
            "conexion": plataforma,
            "resultado": mensaje
        })
    )


@redes_bp.route("/oauth/facebook")
def iniciar_oauth_facebook():
    app_id = os.environ.get("META_FACEBOOK_APP_ID", "").strip()
    if not app_id:
        return respuesta_error("La conexión de Facebook todavía no está configurada.", 503)

    estado = iniciar_estado_oauth("facebook")
    version = os.environ.get("META_GRAPH_VERSION", "v27.0").strip()

    parametros = {
        "client_id": app_id,
        "redirect_uri": obtener_redirect_uri("facebook"),
        "response_type": "code",
        "scope": "pages_show_list,pages_read_engagement,read_insights",
        "state": estado
    }

    destino = (
        f"https://www.facebook.com/{version}/dialog/oauth?"
        + urlencode(parametros)
    )
    return redirect(destino)


@redes_bp.route("/oauth/facebook/callback")
def callback_oauth_facebook():
    if not validar_estado_oauth("facebook"):
        return finalizar_oauth("facebook", "estado_invalido")

    if request.args.get("error"):
        return finalizar_oauth("facebook", "autorizacion_cancelada")

    codigo = request.args.get("code")
    app_id = os.environ.get("META_FACEBOOK_APP_ID", "").strip()
    app_secret = os.environ.get("META_FACEBOOK_APP_SECRET", "").strip()
    version = os.environ.get("META_GRAPH_VERSION", "v27.0").strip()

    if not codigo or not app_id or not app_secret:
        return finalizar_oauth("facebook", "configuracion_incompleta")

    try:
        respuesta = requests.get(
            f"https://graph.facebook.com/{version}/oauth/access_token",
            params={
                "client_id": app_id,
                "client_secret": app_secret,
                "redirect_uri": obtener_redirect_uri("facebook"),
                "code": codigo
            },
            timeout=20
        )
        respuesta.raise_for_status()
        token_usuario = respuesta.json().get("access_token")

        if not token_usuario:
            raise ValueError("Meta no devolvió un token de acceso.")

        paginas = requests.get(
            f"https://graph.facebook.com/{version}/me/accounts",
            params={
                "fields": "id,name,access_token,tasks",
                "access_token": token_usuario
            },
            timeout=20
        )
        paginas.raise_for_status()
        lista = paginas.json().get("data", [])

        if not lista:
            return finalizar_oauth("facebook", "sin_paginas")

        for pagina in lista:
            guardar_conexion(
                plataforma="Facebook",
                cuenta_id=pagina.get("id"),
                nombre=pagina.get("name"),
                token=pagina.get("access_token"),
                metadatos={
                    "tipo": "pagina",
                    "tareas": pagina.get("tasks", [])
                }
            )

        db.session.commit()
        return finalizar_oauth("facebook", "conectada")

    except Exception:
        db.session.rollback()
        return finalizar_oauth("facebook", "error")


@redes_bp.route("/oauth/instagram")
def iniciar_oauth_instagram():
    app_id = os.environ.get("META_INSTAGRAM_APP_ID", "").strip()
    if not app_id:
        return respuesta_error("La conexión de Instagram todavía no está configurada.", 503)

    estado = iniciar_estado_oauth("instagram")

    parametros = {
        "client_id": app_id,
        "redirect_uri": obtener_redirect_uri("instagram"),
        "response_type": "code",
        "scope": "instagram_business_basic",
        "state": estado
    }

    destino = (
        "https://www.instagram.com/oauth/authorize?"
        + urlencode(parametros)
    )
    return redirect(destino)


@redes_bp.route("/oauth/instagram/callback")
def callback_oauth_instagram():
    if not validar_estado_oauth("instagram"):
        return finalizar_oauth("instagram", "estado_invalido")

    if request.args.get("error"):
        return finalizar_oauth("instagram", "autorizacion_cancelada")

    codigo = request.args.get("code")
    app_id = os.environ.get("META_INSTAGRAM_APP_ID", "").strip()
    app_secret = os.environ.get("META_INSTAGRAM_APP_SECRET", "").strip()
    version = os.environ.get("META_GRAPH_VERSION", "v27.0").strip()

    if not codigo or not app_id or not app_secret:
        return finalizar_oauth("instagram", "configuracion_incompleta")

    try:
        token_respuesta = requests.post(
            "https://api.instagram.com/oauth/access_token",
            data={
                "client_id": app_id,
                "client_secret": app_secret,
                "grant_type": "authorization_code",
                "redirect_uri": obtener_redirect_uri("instagram"),
                "code": codigo
            },
            timeout=20
        )
        token_respuesta.raise_for_status()
        datos_token = token_respuesta.json()

        token_corto = datos_token.get("access_token")
        cuenta_id = datos_token.get("user_id")

        if not token_corto or not cuenta_id:
            raise ValueError("Instagram no devolvió los datos de autorización.")

        largo = requests.get(
            "https://graph.instagram.com/access_token",
            params={
                "grant_type": "ig_exchange_token",
                "client_secret": app_secret,
                "access_token": token_corto
            },
            timeout=20
        )
        largo.raise_for_status()
        datos_largos = largo.json()
        token = datos_largos.get("access_token")

        if not token:
            raise ValueError("No se pudo obtener el token de larga duración.")

        perfil = requests.get(
            f"https://graph.instagram.com/{version}/me",
            params={
                "fields": "id,username,account_type",
                "access_token": token
            },
            timeout=20
        )
        perfil.raise_for_status()
        datos_perfil = perfil.json()

        expiracion = datetime.utcnow() + timedelta(
            seconds=int(datos_largos.get("expires_in", 5184000))
        )

        guardar_conexion(
            plataforma="Instagram",
            cuenta_id=datos_perfil.get("id", cuenta_id),
            nombre=datos_perfil.get("username", "Cuenta de Instagram"),
            nombre_usuario=datos_perfil.get("username"),
            token=token,
            expira_en=expiracion,
            metadatos={
                "tipo": datos_perfil.get("account_type")
            }
        )

        db.session.commit()
        return finalizar_oauth("instagram", "conectada")

    except Exception:
        db.session.rollback()
        return finalizar_oauth("instagram", "error")


@redes_bp.route("/conexiones/<int:conexion_id>", methods=["DELETE"])
def desconectar_red_social(conexion_id):
    conexion = ConexionSocial.query.filter_by(
        id=conexion_id,
        usuario_id=obtener_usuario()
    ).first()

    if not conexion:
        return respuesta_error("No se encontró la conexión.", 404)

    db.session.delete(conexion)
    db.session.commit()

    return jsonify({
        "ok": True,
        "mensaje": "La cuenta se desconectó de Huella."
    })
