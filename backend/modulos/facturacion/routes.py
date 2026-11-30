from datetime import datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from flask import Blueprint, jsonify, request, session

from database import db
from models import FacturaInterna


facturacion_bp = Blueprint(
    "facturacion",
    __name__,
    url_prefix="/api/facturacion"
)


def obtener_usuario():
    return session.get("usuario_id")


@facturacion_bp.before_request
def verificar_sesion():
    if not obtener_usuario():
        return jsonify({
            "ok": False,
            "mensaje": "Debes iniciar sesión."
        }), 401


# ============================================================
# CONSULTAR FACTURAS
# ============================================================

@facturacion_bp.route("", methods=["GET"])
def listar_facturas():

    usuario_id = obtener_usuario()

    facturas = FacturaInterna.query.filter_by(
        usuario_id=usuario_id
    ).order_by(
        FacturaInterna.creado_en.desc()
    ).all()

    return jsonify({
        "ok": True,
        "facturas": [
            factura.to_dict()
            for factura in facturas
        ]
    }), 200


# ============================================================
# REGISTRAR FACTURA INTERNA
# ============================================================

@facturacion_bp.route("", methods=["POST"])
def crear_factura():

    datos = request.get_json(silent=True) or {}

    cliente_nombre = str(
        datos.get("cliente_nombre") or ""
    ).strip()

    concepto = str(
        datos.get("concepto") or ""
    ).strip()

    if not cliente_nombre or not concepto:
        return jsonify({
            "ok": False,
            "mensaje": "El cliente y el concepto son obligatorios."
        }), 400

    try:
        subtotal = Decimal(
            str(datos.get("subtotal", "0"))
        )

        if not subtotal.is_finite() or subtotal <= 0:
            raise ValueError()

        subtotal = subtotal.quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP
        )

    except (InvalidOperation, ValueError, TypeError):
        return jsonify({
            "ok": False,
            "mensaje": "El subtotal no es válido."
        }), 400

    iva = (
        subtotal * Decimal("0.16")
    ).quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP
    )

    total = subtotal + iva

    usuario_id = obtener_usuario()

    folio = (
        "HI-"
        + datetime.utcnow().strftime("%Y%m%d%H%M%S%f")
        + "-"
        + str(usuario_id)
    )

    factura = FacturaInterna(
        usuario_id=usuario_id,
        folio=folio,
        cliente_nombre=cliente_nombre,
        cliente_rfc=datos.get("cliente_rfc"),
        codigo_postal=datos.get("codigo_postal"),
        regimen_fiscal=datos.get("regimen_fiscal"),
        uso_cfdi=datos.get("uso_cfdi"),
        concepto=concepto,
        subtotal=subtotal,
        iva=iva,
        total=total,
        estado="Pendiente"
    )

    try:
        db.session.add(factura)
        db.session.commit()

    except Exception:
        db.session.rollback()

        return jsonify({
            "ok": False,
            "mensaje": "No fue posible guardar la factura."
        }), 500

    return jsonify({
        "ok": True,
        "mensaje": "Registro interno creado correctamente.",
        "factura": factura.to_dict()
    }), 201


# ============================================================
# ELIMINAR FACTURA INTERNA
# ============================================================

@facturacion_bp.route("/<int:factura_id>", methods=["DELETE"])
def eliminar_factura(factura_id):

    usuario_id = obtener_usuario()

    factura = FacturaInterna.query.filter_by(
        id=factura_id,
        usuario_id=usuario_id
    ).first()

    if not factura:
        return jsonify({
            "ok": False,
            "mensaje": "No se encontró el registro."
        }), 404

    try:
        db.session.delete(factura)
        db.session.commit()

    except Exception:
        db.session.rollback()

        return jsonify({
            "ok": False,
            "mensaje": "No fue posible eliminar la factura."
        }), 500

    return jsonify({
        "ok": True,
        "mensaje": "Factura eliminada correctamente."
    }), 200


# ============================================================
# ACTUALIZAR ESTADO DE FACTURA
# ============================================================

@facturacion_bp.route("/<int:factura_id>", methods=["PATCH"])
def actualizar_factura(factura_id):

    usuario_id = obtener_usuario()

    factura = FacturaInterna.query.filter_by(
        id=factura_id,
        usuario_id=usuario_id
    ).first()

    if not factura:
        return jsonify({
            "ok": False,
            "mensaje": "No se encontró el registro."
        }), 404

    datos = request.get_json(silent=True) or {}

    estado = datos.get("estado")

    estados_validos = {
        "Pendiente",
        "Pagada",
        "Cancelada"
    }

    if estado not in estados_validos:
        return jsonify({
            "ok": False,
            "mensaje": "El estado indicado no es válido."
        }), 400

    factura.estado = estado

    try:
        db.session.commit()

    except Exception:
        db.session.rollback()

        return jsonify({
            "ok": False,
            "mensaje": "No fue posible actualizar el registro."
        }), 500

    return jsonify({
        "ok": True,
        "mensaje": "Estado actualizado correctamente.",
        "factura": factura.to_dict()
    }), 200