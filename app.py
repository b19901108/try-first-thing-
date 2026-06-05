from flask import Flask, render_template, request, jsonify, send_file
import io
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, HRFlowable
from reportlab.lib.enums import TA_CENTER, TA_LEFT

import os
from flask import Flask

# Works both locally and on Vercel
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

app = Flask(
    __name__,
    template_folder=os.path.join(BASE_DIR, 'templates'),
    static_folder=os.path.join(BASE_DIR, 'static')
)


def calculate_winding_table(slots, poles, phases):
    """
    Motor winding calculator:
    (1) q   = slots / (pole x phase)
    (2) YC  = slots / pole
    (3) G   = (pole x phase) / 2
    (4) g   = G / phase
    (5) gap = (2/3) x YC
    """
    errors = []

    if slots < 6:
        errors.append("Number of slots must be at least 6.")
    if poles % 2 != 0:
        errors.append("Number of poles must be an even number.")
    if slots % (poles * phases) != 0:
        errors.append(
            f"Slots ({slots}) must be divisible by poles x phases "
            f"({poles} x {phases} = {poles * phases}) for a balanced winding."
        )

    if errors:
        return {"errors": errors}

    q   = slots // (poles * phases)
    YC  = slots // poles
    G   = (poles * phases) // 2
    g   = G // phases
    gap = round((2 / 3) * YC)

    phase_labels = ["U", "V", "W", "X", "Y", "Z"][:phases]

    rows     = []
    slot_map = {}

    for pole in range(poles):
        polarity    = "N" if pole % 2 == 0 else "S"
        phase_cells = []
        u_start     = 1 + pole * YC

        for ph in range(phases):
            coil_slots = []
            for i in range(q):
                slot = u_start + ph * gap + i
                while slot > slots:
                    slot -= slots
                coil_slots.append(slot)
                slot_map[slot] = ph
            phase_cells.append(coil_slots)

        rows.append({
            "pole_number": pole + 1,
            "polarity":    polarity,
            "phase_cells": phase_cells,
        })

    return {
        "errors":       [],
        "slots":        slots,
        "poles":        poles,
        "phases":       phases,
        "q":            q,
        "YC":           YC,
        "G":            G,
        "g":            g,
        "gap":          gap,
        "pole_pairs":   poles // 2,
        "phase_labels": phase_labels,
        "rows":         rows,
        "slot_map":     slot_map,
    }


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/calculate", methods=["POST"])
def calculate():
    data = request.get_json()
    try:
        slots  = int(data.get("slots",  36))
        poles  = int(data.get("poles",   4))
        phases = int(data.get("phases",  3))
    except (ValueError, TypeError):
        return jsonify({"errors": ["Invalid input values."]}), 400

    result = calculate_winding_table(slots, poles, phases)
    return jsonify(result)


@app.route("/winding")
def winding():
    return render_template("winding.html")


@app.route("/export-pdf", methods=["POST"])
def export_pdf():
    data = request.get_json()

    try:
        slots  = int(data.get("slots",  36))
        poles  = int(data.get("poles",   4))
        phases = int(data.get("phases",  3))
    except (ValueError, TypeError):
        return jsonify({"errors": ["Invalid input values."]}), 400

    rpm   = data.get("rpm",  None)
    freq  = data.get("freq", None)
    sync  = data.get("sync", None)
    slip  = data.get("slip", None)

    result = calculate_winding_table(slots, poles, phases)
    if result.get("errors"):
        return jsonify({"errors": result["errors"]}), 400

    # ── PDF setup ──
    buffer = io.BytesIO()
    doc    = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=15*mm, rightMargin=15*mm,
        topMargin=15*mm,  bottomMargin=15*mm
    )
    W = A4[0] - 30*mm

    # ── Styles ──
    title_style = ParagraphStyle(
        'MyTitle',
        fontSize=18,
        fontName='Helvetica-Bold',
        textColor=colors.HexColor('#0d1b3e'),
        alignment=TA_CENTER,
        spaceAfter=2*mm
    )
    sub_style = ParagraphStyle(
        'MySub',
        fontSize=10,
        fontName='Helvetica',
        textColor=colors.HexColor('#5a6272'),
        alignment=TA_CENTER,
        spaceAfter=6*mm
    )
    section_style = ParagraphStyle(
        'MySection',
        fontSize=12,
        fontName='Helvetica-Bold',
        textColor=colors.HexColor('#1a5fa5'),
        spaceBefore=6*mm,
        spaceAfter=3*mm
    )
    footer_style = ParagraphStyle(
        'MyFooter',
        fontSize=8,
        fontName='Helvetica',
        textColor=colors.HexColor('#8a94a6'),
        alignment=TA_CENTER
    )

    story = []

    # ── HEADER ──
    story.append(Paragraph("Motor Winding Calculator", title_style))
    story.append(Paragraph("Professional Winding Report", sub_style))
    story.append(HRFlowable(
        width=W, thickness=2,
        color=colors.HexColor('#0d1b3e'),
        spaceAfter=6*mm
    ))

    # ── STEP 1: POLE PARAMETERS ──
    if rpm or freq:
        story.append(Paragraph("Step 1 - Pole Calculator", section_style))

        pole_data = [['Parameter', 'Value']]
        if rpm:
            pole_data.append(['Motor Speed', str(rpm) + ' RPM'])
        if freq:
            pole_data.append(['Frequency', str(freq) + ' Hz'])
        if sync:
            pole_data.append(['Synchronous Speed', str(sync) + ' RPM'])
        if slip:
            pole_data.append(['Slip', str(slip) + '%'])
        pole_data.append(['Calculated Poles (P)', str(poles)])
        pole_data.append(['Pole Pairs', str(poles // 2)])

        pole_table = Table(pole_data, colWidths=[W*0.5, W*0.5])
        pole_table.setStyle(TableStyle([
            ('BACKGROUND',    (0,0), (-1,0),  colors.HexColor('#0d1b3e')),
            ('TEXTCOLOR',     (0,0), (-1,0),  colors.white),
            ('FONTNAME',      (0,0), (-1,0),  'Helvetica-Bold'),
            ('FONTSIZE',      (0,0), (-1,-1), 10),
            ('ALIGN',         (0,0), (-1,-1), 'LEFT'),
            ('FONTNAME',      (0,1), (-1,-1), 'Helvetica'),
            ('ROWBACKGROUNDS',(0,1), (-1,-1),
             [colors.HexColor('#f4f6f9'), colors.white]),
            ('GRID',          (0,0), (-1,-1), 0.5, colors.HexColor('#d0d7e3')),
            ('LEFTPADDING',   (0,0), (-1,-1), 8),
            ('RIGHTPADDING',  (0,0), (-1,-1), 8),
            ('TOPPADDING',    (0,0), (-1,-1), 5),
            ('BOTTOMPADDING', (0,0), (-1,-1), 5),
        ]))
        story.append(pole_table)
        story.append(Spacer(1, 6*mm))

    # ── STEP 2: KEY PARAMETERS ──
    story.append(Paragraph("Step 2 - Winding Parameters", section_style))

    param_data = [
        ['Parameter', 'Formula', 'Value'],
        ['Slots per pole per phase (q)', 'S / (P x m)',    str(result['q'])],
        ['Coil pitch (YC)',              'S / P',           str(result['YC'])],
        ['Total coil groups (G)',        '(P x m) / 2',    str(result['G'])],
        ['Groups per phase (g)',         'G / m',           str(result['g'])],
        ['Phase gap',                    '(2/3) x YC',     str(result['gap'])],
        ['Pole pairs',                   'P / 2',           str(result['pole_pairs'])],
        ['Total slots (S)',              '-',               str(slots)],
        ['Poles (P)',                    '-',               str(poles)],
        ['Phases (m)',                   '-',               str(phases)],
    ]

    param_table = Table(param_data, colWidths=[W*0.45, W*0.3, W*0.25])
    param_table.setStyle(TableStyle([
        ('BACKGROUND',    (0,0), (-1,0),  colors.HexColor('#0d1b3e')),
        ('TEXTCOLOR',     (0,0), (-1,0),  colors.white),
        ('FONTNAME',      (0,0), (-1,0),  'Helvetica-Bold'),
        ('FONTSIZE',      (0,0), (-1,-1), 10),
        ('ALIGN',         (0,0), (-1,-1), 'LEFT'),
        ('ALIGN',         (2,0), (2,-1),  'CENTER'),
        ('FONTNAME',      (0,1), (-1,-1), 'Helvetica'),
        ('ROWBACKGROUNDS',(0,1), (-1,-1),
         [colors.HexColor('#f4f6f9'), colors.white]),
        ('GRID',          (0,0), (-1,-1), 0.5, colors.HexColor('#d0d7e3')),
        ('LEFTPADDING',   (0,0), (-1,-1), 8),
        ('RIGHTPADDING',  (0,0), (-1,-1), 8),
        ('TOPPADDING',    (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
    ]))
    story.append(param_table)
    story.append(Spacer(1, 6*mm))

    # ── WINDING DISTRIBUTION TABLE ──
    story.append(Paragraph("Winding Distribution Table", section_style))

    ph_labels     = result['phase_labels']
    ph_colors_hex = ['#dceefb', '#d9f0df', '#fae4da']

    header       = ['Pole'] + [f'{ph}1 - {ph}{result["q"]}' for ph in ph_labels]
    winding_data = [header]

    for row in result['rows']:
        r = [row['polarity']]
        for cell in row['phase_cells']:
            r.append(', '.join(str(s) for s in cell))
        winding_data.append(r)

    col_w         = W / (phases + 1)
    winding_table = Table(
        winding_data,
        colWidths=[col_w * 0.6] + [col_w] * phases
    )

    ts = [
        ('BACKGROUND',  (0,0), (-1,0),  colors.HexColor('#0d1b3e')),
        ('TEXTCOLOR',   (0,0), (-1,0),  colors.white),
        ('FONTNAME',    (0,0), (-1,0),  'Helvetica-Bold'),
        ('FONTSIZE',    (0,0), (-1,-1), 9),
        ('ALIGN',       (0,0), (-1,-1), 'CENTER'),
        ('FONTNAME',    (0,1), (-1,-1), 'Helvetica'),
        ('GRID',        (0,0), (-1,-1), 0.5, colors.HexColor('#d0d7e3')),
        ('LEFTPADDING', (0,0), (-1,-1), 6),
        ('RIGHTPADDING',(0,0), (-1,-1), 6),
        ('TOPPADDING',  (0,0), (-1,-1), 4),
        ('BOTTOMPADDING',(0,0),(-1,-1), 4),
    ]

    for i, row in enumerate(result['rows'], start=1):
        bg = colors.HexColor('#f7fbff') if row['polarity'] == 'N' \
             else colors.HexColor('#fdf7ff')
        ts.append(('BACKGROUND', (0,i), (0,i), bg))
        for ph in range(phases):
            pc = colors.HexColor(
                ph_colors_hex[ph] if ph < 3 else '#f4f6f9'
            )
            ts.append(('BACKGROUND', (ph+1,i), (ph+1,i), pc))

    winding_table.setStyle(TableStyle(ts))
    story.append(winding_table)

    # ── FOOTER ──
    story.append(Spacer(1, 8*mm))
    story.append(HRFlowable(
        width=W, thickness=1,
        color=colors.HexColor('#d0d7e3')
    ))
    story.append(Spacer(1, 2*mm))
    story.append(Paragraph(
        "Generated by Motor Winding Calculator - Professional Tool",
        footer_style
    ))

    doc.build(story)
    buffer.seek(0)

    return send_file(
        buffer,
        mimetype='application/pdf',
        as_attachment=True,
        download_name=f'winding_S{slots}_P{poles}_M{phases}.pdf'
    )


# For local testing only
if __name__ == "__main__":
    app.run(debug=False, host='0.0.0.0', port=int(os.environ.get('PORT', 5000)))