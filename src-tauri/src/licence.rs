// Filebench Pro licence keys, checked on this computer. Nothing goes online.
//
// A key looks like FB1.<details>.<signature>, both parts in URL-safe base64. The details are a little JSON:
//   {"v":1,"id":"k7f3…","to":"Sam Lee","ed":"pro","at":"2026-12-19"}
// and the signature is an Ed25519 signature of exactly those bytes. Only the person who sells Filebench Pro
// has the private half of the signing key; the public half is below, so anyone can check a key but nobody
// else can make one. The key is kept in ~/.filebench/licence.txt.
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use ed25519_dalek::{Signature, Verifier, VerifyingKey};

/// The public half of the licence signing key (the private half is kept by the seller, never in this repo).
const PUBLIC_KEY: [u8; 32] = [
    0x66, 0xa6, 0xe1, 0x98, 0xd3, 0x76, 0x76, 0x25, 0xca, 0x01, 0xeb, 0x63, 0x97, 0x3b, 0xd1, 0xc1,
    0xde, 0xbb, 0x61, 0x85, 0xf3, 0x0e, 0x04, 0x31, 0x83, 0x90, 0x9c, 0x1e, 0xb5, 0x25, 0xb2, 0x3d,
];

/// Keys that were refunded or shared publicly, by id. They stop working with the next update.
const TURNED_OFF: &[&str] = &[];

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug, PartialEq)]
pub struct Licence {
    pub id: String,
    /// who it was sold to, shown in the app; may be empty
    #[serde(default)]
    pub to: String,
    /// the edition, "pro" for now
    pub ed: String,
    /// the day it was made, YYYY-MM-DD
    pub at: String,
}

const NOT_A_KEY: &str = "That isn’t a Filebench licence key. Check that you copied all of it, from FB1. to the end.";

pub fn check_with(key: &str, public: &[u8; 32]) -> Result<Licence, String> {
    // keys pasted from an email may be broken over lines or have spaces around them
    let key: String = key.chars().filter(|c| !c.is_whitespace()).collect();
    let mut parts = key.split('.');
    let (Some("FB1"), Some(details), Some(sig), None) = (parts.next(), parts.next(), parts.next(), parts.next()) else {
        return Err(NOT_A_KEY.into());
    };
    let details = URL_SAFE_NO_PAD.decode(details).map_err(|_| NOT_A_KEY)?;
    let sig: [u8; 64] = URL_SAFE_NO_PAD.decode(sig).ok().and_then(|s| s.try_into().ok()).ok_or(NOT_A_KEY)?;
    let public = VerifyingKey::from_bytes(public).map_err(|e| e.to_string())?;
    public
        .verify(&details, &Signature::from_bytes(&sig))
        .map_err(|_| "This licence key isn’t valid. It may have been changed, or typed with a mistake.".to_string())?;
    let licence: Licence = serde_json::from_slice(&details).map_err(|_| NOT_A_KEY)?;
    if TURNED_OFF.contains(&licence.id.as_str()) {
        return Err("This licence key has been turned off. If you think that’s a mistake, get in touch.".into());
    }
    Ok(licence)
}

pub fn check(key: &str) -> Result<Licence, String> {
    check_with(key, &PUBLIC_KEY)
}

fn file() -> std::path::PathBuf {
    crate::ring_home().join("licence.txt")
}

/// The licence on this computer, if there is a valid one.
#[tauri::command]
pub fn licence_status() -> Option<Licence> {
    std::fs::read_to_string(file()).ok().and_then(|k| check(&k).ok())
}

/// Checks a key and, if it's valid, keeps it.
#[tauri::command]
pub fn licence_activate(key: String) -> Result<Licence, String> {
    let licence = check(&key)?;
    let key: String = key.chars().filter(|c| !c.is_whitespace()).collect();
    std::fs::create_dir_all(crate::ring_home()).map_err(crate::err)?;
    std::fs::write(file(), key).map_err(crate::err)?;
    Ok(licence)
}

/// Removes the key from this computer (to move it to another one).
#[tauri::command]
pub fn licence_remove() -> Result<(), String> {
    match std::fs::remove_file(file()) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(crate::err(e)),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};

    fn make(signer: &SigningKey, details: &str) -> String {
        let sig = signer.sign(details.as_bytes());
        format!("FB1.{}.{}", URL_SAFE_NO_PAD.encode(details), URL_SAFE_NO_PAD.encode(sig.to_bytes()))
    }

    #[test]
    fn accepts_good_keys_and_refuses_the_rest() {
        let signer = SigningKey::from_bytes(&[7; 32]);
        let public = signer.verifying_key().to_bytes();
        let details = r#"{"v":1,"id":"abc123","to":"Sam Lee","ed":"pro","at":"2026-12-19"}"#;
        let key = make(&signer, details);

        let ok = check_with(&key, &public).unwrap();
        assert_eq!((ok.id.as_str(), ok.to.as_str(), ok.ed.as_str()), ("abc123", "Sam Lee", "pro"));
        // broken over lines in an email
        let wrapped = format!("  {}\n{}  ", &key[..40], &key[40..]);
        assert_eq!(check_with(&wrapped, &public).unwrap(), ok);

        // a changed name breaks the signature
        let forged = make(&signer, details).replace(&URL_SAFE_NO_PAD.encode(details), &URL_SAFE_NO_PAD.encode(details.replace("Sam", "Max")));
        assert!(check_with(&forged, &public).unwrap_err().contains("isn’t valid"));
        // signed by someone else
        let other = SigningKey::from_bytes(&[9; 32]);
        assert!(check_with(&make(&other, details), &public).is_err());
        // not a key at all
        for junk in ["", "hello", "FB1.abc", "FB2.a.b", &format!("{key}.x")] {
            assert!(check_with(junk, &public).unwrap_err().contains("isn’t a Filebench licence key"), "{junk}");
        }
    }

    #[test]
    fn the_built_in_key_is_a_real_public_key() {
        assert!(VerifyingKey::from_bytes(&PUBLIC_KEY).is_ok());
    }

    /// Checks a real key made by the seller's key tool, when one is given:
    ///   FILEBENCH_TEST_LICENCE=FB1.… cargo test real_key
    /// (Real keys unlock Pro, so none is kept in this public repo.)
    #[test]
    fn real_key() {
        if let Ok(key) = std::env::var("FILEBENCH_TEST_LICENCE") {
            let l = check(&key).expect("the key should check");
            assert_eq!(l.ed, "pro");
        }
    }
}
