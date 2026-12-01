//! Cargo/TauriのSemVerを、Windows共通配布の3～4成分版へ変換する。
pub fn from_semver(value: &str) -> Result<String, &'static str> {
    let mut split = value.split('+');
    let base = split.next().ok_or("版が空です")?;
    let revision = split.next();
    if split.next().is_some() {
        return Err("build成分が複数あります");
    }
    fn component(value: &str) -> bool {
        !value.is_empty()
            && value.bytes().all(|b| b.is_ascii_digit())
            && (value == "0" || !value.starts_with('0'))
            && value.parse::<u16>().is_ok()
    }
    if base.split('.').count() != 3 || !base.split('.').all(component) {
        return Err("基本版は0～65535の3成分が必要です");
    }
    match revision {
        None => Ok(base.to_owned()),
        Some(rev) if component(rev) && rev != "0" => Ok(format!("{base}.{rev}")),
        _ => Err("訂正番号は1～65535が必要です"),
    }
}

pub fn current() -> String {
    from_semver(env!("CARGO_PKG_VERSION")).expect("ビルド時に検証済みの製品版")
}

#[cfg(test)]
mod tests {
    use super::from_semver;

    #[test]
    fn preserves_initial_and_corrected_versions() {
        for (input, expected) in [
            ("0.1.3", "0.1.3"),
            ("0.1.3+1", "0.1.3.1"),
            ("0.1.3+12", "0.1.3.12"),
            ("65535.65535.65535+65535", "65535.65535.65535.65535"),
        ] {
            assert_eq!(from_semver(input).unwrap(), expected);
        }
    }

    #[test]
    fn rejects_ambiguous_or_unrepresentable_versions() {
        for value in [
            "",
            "0.1",
            "0.1.3.1",
            "0.1.3+0",
            "0.1.3+01",
            "0.1.3+65536",
            "65536.1.3",
            "0.1.3-beta",
            "0.1.3+1+2",
            "0.1.3+abc",
        ] {
            assert!(from_semver(value).is_err(), "{value}");
        }
    }
}
