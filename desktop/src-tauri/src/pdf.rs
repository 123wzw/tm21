use printpdf::*;
use printpdf::path::{PaintMode, WindingOrder};
use std::fs::File;
use std::io::BufWriter;
use anyhow::{Result, Context};
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Debug)]
struct SimpleScore {
    title: String,
    measures: Vec<SimpleMeasure>,
    time_signature: (i32, i32),
    clef: String,
}

#[derive(Serialize, Deserialize, Debug)]
struct SimpleMeasure {
    number: i32,
    notes: Vec<SimpleNote>,
}

#[derive(Serialize, Deserialize, Debug)]
struct SimpleNote {
    pitch: SimplePitch,
    note_type: String,
    rest: Option<bool>,
}

#[derive(Serialize, Deserialize, Debug)]
struct SimplePitch {
    step: String,
    octave: i32,
}

fn to_f32(v: f64) -> f32 {
    v as f32
}

fn add_text(layer: &PdfLayerReference, text: String, font_size: f64, x: Mm, y: Mm, font: &IndirectFontRef) {
    layer.begin_text_section();
    layer.set_text_cursor(x, y);
    layer.set_font(font, to_f32(font_size));
    layer.write_text(text, font);
    layer.end_text_section();
}

fn add_line(layer: &PdfLayerReference, x1: f64, y1: f64, x2: f64, y2: f64) {
    let points = vec![
        (Point::new(Mm(to_f32(x1)), Mm(to_f32(y1))), false),
        (Point::new(Mm(to_f32(x2)), Mm(to_f32(y2))), false),
    ];
    let line = Line {
        points,
        is_closed: false,
    };
    layer.add_line(line);
}

fn add_polygon(layer: &PdfLayerReference, points: Vec<(Point, bool)>, filled: bool) {
    let mode = if filled {
        PaintMode::Fill
    } else {
        PaintMode::Stroke
    };
    let polygon = Polygon {
        rings: vec![points],
        winding_order: WindingOrder::EvenOdd,
        mode,
    };
    layer.add_polygon(polygon);
}

pub fn export_score_to_pdf(score_data: &str, title: &str, output_path: &str) -> Result<String> {
    let score: SimpleScore = serde_json::from_str(score_data)
        .unwrap_or_else(|_| SimpleScore {
            title: title.to_string(),
            measures: Vec::new(),
            time_signature: (4, 4),
            clef: "treble".to_string(),
        });

    let (doc, page1, layer1) = PdfDocument::new(
        &score.title,
        Mm(210.0),
        Mm(297.0),
        "Layer 1",
    );

    let current_layer = doc.get_page(page1).get_layer(layer1);

    let font = doc.add_builtin_font(BuiltinFont::HelveticaBold)?;
    let regular_font = doc.add_builtin_font(BuiltinFont::Helvetica)?;

    add_text(&current_layer, score.title.clone(), 24.0, Mm(25.0), Mm(270.0), &font);

    let timestamp = format!("Generated: {}", chrono::Local::now().format("%Y-%m-%d %H:%M"));
    add_text(&current_layer, timestamp, 10.0, Mm(25.0), Mm(260.0), &regular_font);

    draw_staff(&current_layer, &regular_font, 25.0, 230.0, score.clef.as_str());

    let measure_width = 40.0;
    let start_x = 35.0;

    for (i, measure) in score.measures.iter().take(8).enumerate() {
        let x = start_x + (i as f64) * measure_width;

        draw_measure_line(&current_layer, x, 230.0);
        draw_measure_number(&current_layer, &regular_font, x, 238.0, measure.number);

        let mut note_offset = 0.0;
        for note in &measure.notes {
            if note.rest.unwrap_or(false) {
                draw_rest(&current_layer, x + 5.0 + note_offset, 230.0, &note.note_type);
            } else {
                draw_note(&current_layer, x + 5.0 + note_offset, 230.0, note);
            }
            note_offset += 8.0;
        }
    }

    let file = File::create(output_path)
        .with_context(|| format!("Could not create file: {}", output_path))?;
    doc.save(&mut BufWriter::new(file))
        .with_context(|| "Could not save PDF document")?;

    Ok(output_path.to_string())
}

fn draw_staff(layer: &PdfLayerReference, font: &IndirectFontRef, x: f64, y: f64, clef: &str) {
    for i in 0..5 {
        let line_y = y + (i as f64) * 3.5;
        add_line(layer, x, line_y, 180.0, line_y);
    }

    let clef_symbol = match clef {
        "bass" => "F",
        "alto" => "C",
        "tenor" => "C",
        _ => "G",
    };
    add_text(layer, clef_symbol.to_string(), 24.0, Mm(to_f32(x + 2.0)), Mm(to_f32(y + 3.0)), &font);

    add_text(layer, "4".to_string(), 14.0, Mm(to_f32(x + 12.0)), Mm(to_f32(y + 7.0)), &font);
    add_text(layer, "4".to_string(), 14.0, Mm(to_f32(x + 12.0)), Mm(to_f32(y + 2.0)), &font);
}

fn draw_measure_line(layer: &PdfLayerReference, x: f64, y: f64) {
    add_line(layer, x, y, x, y + 14.0);
}

fn draw_measure_number(layer: &PdfLayerReference, font: &IndirectFontRef, x: f64, y: f64, number: i32) {
    add_text(layer, number.to_string(), 8.0, Mm(to_f32(x + 1.0)), Mm(to_f32(y + 16.0)), &font);
}

fn draw_note(layer: &PdfLayerReference, x: f64, staff_y: f64, note: &SimpleNote) {
    use std::collections::HashMap;
    let step_to_y: HashMap<&str, f64> = [
        ("C", 0.0),
        ("D", 1.75),
        ("E", 3.5),
        ("F", 5.25),
        ("G", 7.0),
        ("A", 8.75),
        ("B", 10.5),
    ].iter().cloned().collect();

    let octave_offset = (note.pitch.octave - 4) as f64 * 12.25;
    let base_y = step_to_y.get(note.pitch.step.as_str()).unwrap_or(&0.0);
    let note_y = staff_y + base_y + octave_offset;

    match note.note_type.as_str() {
        "whole" => {
            draw_ellipse(layer, x, note_y, 2.5, 1.8, false);
        }
        "half" => {
            draw_ellipse(layer, x, note_y, 2.2, 1.6, false);
            draw_stem(layer, x + 2.0, note_y, 8.0);
        }
        "quarter" => {
            draw_ellipse(layer, x, note_y, 2.2, 1.6, true);
            draw_stem(layer, x + 2.0, note_y, 8.0);
        }
        "eighth" => {
            draw_ellipse(layer, x, note_y, 2.2, 1.6, true);
            draw_stem(layer, x + 2.0, note_y, 8.0);
            draw_flag(layer, x + 2.0, note_y + 8.0);
        }
        "sixteenth" => {
            draw_ellipse(layer, x, note_y, 2.2, 1.6, true);
            draw_stem(layer, x + 2.0, note_y, 8.0);
            draw_flag(layer, x + 2.0, note_y + 8.0);
            draw_flag(layer, x + 2.0, note_y + 6.0);
        }
        _ => {
            draw_ellipse(layer, x, note_y, 2.2, 1.6, true);
            draw_stem(layer, x + 2.0, note_y, 8.0);
        }
    }
}

fn draw_rest(layer: &PdfLayerReference, x: f64, y: f64, note_type: &str) {
    match note_type {
        "whole" => {
            add_line(layer, x - 2.0, y + 7.0, x + 2.0, y + 7.0);
        }
        "half" => {
            add_line(layer, x - 2.0, y + 10.5, x + 2.0, y + 10.5);
        }
        "quarter" => {
            let points = vec![
                (Point::new(Mm(to_f32(x)), Mm(to_f32(y + 12.0))), false),
                (Point::new(Mm(to_f32(x + 1.5)), Mm(to_f32(y + 9.0))), false),
                (Point::new(Mm(to_f32(x - 1.0)), Mm(to_f32(y + 6.0))), false),
                (Point::new(Mm(to_f32(x + 1.0)), Mm(to_f32(y + 3.0))), false),
            ];
            let line = Line {
                points,
                is_closed: false,
            };
            layer.add_line(line);
        }
        _ => {
            let points = vec![
                (Point::new(Mm(to_f32(x)), Mm(to_f32(y + 12.0))), false),
                (Point::new(Mm(to_f32(x + 1.5)), Mm(to_f32(y + 9.0))), false),
                (Point::new(Mm(to_f32(x - 1.0)), Mm(to_f32(y + 6.0))), false),
                (Point::new(Mm(to_f32(x + 1.0)), Mm(to_f32(y + 3.0))), false),
            ];
            let line = Line {
                points,
                is_closed: false,
            };
            layer.add_line(line);
        }
    }
}

fn draw_ellipse(layer: &PdfLayerReference, x: f64, y: f64, rx: f64, ry: f64, filled: bool) {
    let mut points = Vec::new();
    for i in 0..36 {
        let angle = (i as f64) * 10.0 * std::f64::consts::PI / 180.0;
        let px = x + rx * angle.cos();
        let py = y + ry * angle.sin();
        points.push((Point::new(Mm(to_f32(px)), Mm(to_f32(py))), i == 0));
    }
    add_polygon(layer, points, filled);
}

fn draw_stem(layer: &PdfLayerReference, x: f64, y: f64, height: f64) {
    add_line(layer, x, y, x, y + height);
}

fn draw_flag(layer: &PdfLayerReference, x: f64, y: f64) {
    let points = vec![
        (Point::new(Mm(to_f32(x)), Mm(to_f32(y))), false),
        (Point::new(Mm(to_f32(x + 3.0)), Mm(to_f32(y - 1.0))), false),
        (Point::new(Mm(to_f32(x + 4.0)), Mm(to_f32(y - 3.0))), false),
        (Point::new(Mm(to_f32(x)), Mm(to_f32(y - 4.0))), false),
    ];
    let line = Line {
        points,
        is_closed: true,
    };
    layer.add_line(line);
}
