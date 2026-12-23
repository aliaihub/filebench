use std::path::{Path, PathBuf};
use std::{env, fs};

fn main() {
    extra();
    tauri_build::build()
}

/// Some builds add parts of their own from a folder outside this repo, like scripts/build-web.mjs does for the pages.
/// Without that folder there are none, and the app is complete without them.
fn extra() {
    println!("cargo:rerun-if-env-changed=FILEBENCH_PRO");
    let here = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
    let dir = env::var("FILEBENCH_PRO").map(PathBuf::from).unwrap_or_else(|_| here.join("../../filebench-pro"));
    let file = dir.join("native/mod.rs");
    // watching a folder that isn't there would build everything again each time
    if dir.is_dir() {
        println!("cargo:rerun-if-changed={}", if file.exists() { dir.join("native") } else { dir.clone() }.display());
    }
    let code = if file.exists() {
        format!("#[path = {:?}]\nmod parts;\npub use parts::call;\n", fs::canonicalize(&file).unwrap().display().to_string().trim_start_matches(r"\\?\"))
    } else {
        "pub async fn call(_: &str, _: serde_json::Value) -> Result<serde_json::Value, String> { Err(\"ENOENT: this build has no extra parts\".into()) }\n".into()
    };
    let out = Path::new(&env::var("OUT_DIR").unwrap()).join("extra.rs");
    if fs::read_to_string(&out).ok().as_deref() != Some(&code) {
        fs::write(out, code).unwrap();
    }
}
