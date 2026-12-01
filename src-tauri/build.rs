#[allow(dead_code)]
#[path = "src/product_version.rs"]
mod product_version;

fn main() {
    let version = env!("CARGO_PKG_VERSION");
    let product = product_version::from_semver(version).expect("製品版の形式が不正です");
    for (path, expected) in [
        ("../package.json", version),
        ("../package-lock.json", version),
        ("tauri.conf.json", version),
        ("../tool.json", product.as_str()),
    ] {
        println!("cargo:rerun-if-changed={path}");
        let json: serde_json::Value =
            serde_json::from_slice(&std::fs::read(path).expect("版定義を読めません"))
                .expect("版定義のJSONが不正です");
        assert_eq!(json["version"].as_str(), Some(expected), "版不一致: {path}");
        if path == "../package-lock.json" {
            assert_eq!(
                json["packages"][""]["version"].as_str(),
                Some(expected),
                "npm lockの自製品版不一致"
            );
        }
    }
    tauri_build::build()
}
