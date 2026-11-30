from datetime import datetime

from flask import Blueprint, jsonify, request, session

from database import db
from models import CuentaSocial, PublicacionSocial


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
        "nota": (
            "Las cuentas y métricas son registros manuales. "
            "Todavía no existe conexión directa con las plataformas."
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

    datos = request.get_json(silent=True) or {}

    plataforma = str(
        datos.get("plataforma", "")
    ).strip()

    contenido = str(
        datos.get("contenido", "")
    ).strip()

    if plataforma not in PLATAFORMAS:
        return respuesta_error(
            "Selecciona una plataforma válida."
        )

    if not contenido:
        return respuesta_error(
            "Escribe el contenido de la publicación."
        )

    programada = None

    fecha = str(
        datos.get("programada_para", "")
    ).strip()

    if fecha:
        try:
            programada = datetime.fromisoformat(fecha)
        except ValueError:
            return respuesta_error(
                "La fecha programada no es válida."
            )

    estado = (
        "Programada"
        if programada
        else "Borrador"
    )

    publicacion = PublicacionSocial(
        usuario_id=obtener_usuario(),
        plataforma=plataforma,
        contenido=contenido,
        estado=estado,
        programada_para=programada
    )

    db.session.add(publicacion)
    db.session.commit()

    return jsonify({
        "ok": True,
        "publicacion": publicacion.to_dict()
    }), 201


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

    db.session.delete(publicacion)
    db.session.commit()

    return jsonify({
        "ok": True,
        "mensaje": "Publicación eliminada correctamente."
    })