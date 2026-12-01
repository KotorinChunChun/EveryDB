export function productVersion(version) {
  if (typeof version !== "string" || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\+([1-9]\d*))?$/.test(version)) throw new Error("製品版の形式が不正です");
  if (version.split(/[.+]/).some(part => Number(part) > 65535)) throw new Error("Windowsの版上限を超えています");
  return version.replace("+", ".");
}
