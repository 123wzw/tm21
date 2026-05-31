use yrs::{Doc, Options, ReadTxn, Transact, Update, StateVector, Text, Map, Array};
use yrs::updates::decoder::Decode;
use yrs::updates::encoder::Encode;
use anyhow::{Result, Context};

pub fn create_new_doc() -> Result<Vec<u8>> {
    let doc = Doc::with_options(Options {
        offset_kind: yrs::OffsetKind::Utf16,
        ..Default::default()
    });

    let _ = doc.get_or_insert_array("measures");
    let _ = doc.get_or_insert_text("title");

    let txn = doc.transact();
    let state = txn.encode_state_as_update_v1(&StateVector::default());
    Ok(state)
}

pub fn merge_updates(base_state: &[u8], update: &[u8]) -> Result<Vec<u8>> {
    let doc = Doc::new();

    if !base_state.is_empty() {
        let mut txn = doc.transact_mut();
        let decoded = Update::decode_v1(base_state)
            .context("Failed to decode base state")?;
        txn.apply_update(decoded);
    }

    if !update.is_empty() {
        let mut txn = doc.transact_mut();
        let decoded = Update::decode_v1(update)
            .context("Failed to decode update")?;
        txn.apply_update(decoded);
    }

    let txn = doc.transact();
    let merged_state = txn.encode_state_as_update_v1(&StateVector::default());
    Ok(merged_state)
}

pub fn get_state_vector(state: &[u8]) -> Result<Vec<u8>> {
    let doc = Doc::new();

    if !state.is_empty() {
        let mut txn = doc.transact_mut();
        let decoded = Update::decode_v1(state)
            .context("Failed to decode state")?;
        txn.apply_update(decoded);
    }

    let txn = doc.transact();
    let sv = txn.state_vector();
    Ok(sv.encode_v1())
}

pub fn diff_states(from_state: &[u8], to_state: &[u8]) -> Result<Vec<u8>> {
    let sv_bytes = get_state_vector(from_state)?;
    let sv = StateVector::decode_v1(&sv_bytes)
        .context("Failed to decode state vector")?;

    let doc = Doc::new();
    if !to_state.is_empty() {
        let mut txn = doc.transact_mut();
        let decoded = Update::decode_v1(to_state)
            .context("Failed to decode target state")?;
        txn.apply_update(decoded);
    }

    let txn = doc.transact();
    let diff = txn.encode_state_as_update_v1(&sv);
    Ok(diff)
}

pub fn create_empty_score_state(title: &str) -> Result<Vec<u8>> {
    let doc = Doc::new();

    let title_text = doc.get_or_insert_text("title");
    let mut txn = doc.transact_mut();
    title_text.insert(&mut txn, 0, title);

    let measures = doc.get_or_insert_array("measures");
    let measure_map = measures.insert(&mut txn, 0, yrs::MapPrelim::<yrs::Any>::new());
    measure_map.insert(&mut txn, "number", 1);
    let empty_notes: Vec<yrs::Any> = Vec::new();
    let notes_array = measure_map.insert(&mut txn, "notes", yrs::ArrayPrelim::from(empty_notes));
    let _ = notes_array;

    let time_sig = doc.get_or_insert_map("time_signature");
    time_sig.insert(&mut txn, "beats", 4);
    time_sig.insert(&mut txn, "beat_type", 4);

    let key_sig = doc.get_or_insert_map("key_signature");
    key_sig.insert(&mut txn, "fifths", 0);
    key_sig.insert(&mut txn, "mode", "major");

    let clef = doc.get_or_insert_text("clef");
    clef.insert(&mut txn, 0, "treble");

    let state = txn.encode_state_as_update_v1(&StateVector::default());
    Ok(state)
}
