#!/usr/bin/env bash
# Spike 1 and 2: sign every spike document with one library, then check each signed XML with
# ZATCA's SDK validator and with the developer-portal sandbox compliance API.
# Usage: ./run.sh <khaledhajsalem|sevaske>
# Needs: a JDK (JAVA_HOME), the SDK unpacked under sdk/, and sandbox credentials under
# out/sandbox/ (php khaledhajsalem/request-sandbox-csid.php). Writes results/<library>.tsv.
set -euo pipefail

library="$1"
here="$(cd "$(dirname "$0")" && pwd)"
documents="$here/../2-vat-rule/documents"
sdk="$here/sdk/zatca-envoice-sdk-203"
out="$here/out/$library"
results="$here/results/$library.tsv"
mkdir -p "$out" "$here/results"

validate_with_sdk() {
  FATOORA_HOME="$sdk/Apps" SDK_CONFIG="$sdk/Configuration/config.json" \
    "${JAVA_HOME:?set JAVA_HOME to a JDK}/bin/java" -Djdk.module.illegalAccess=deny \
    -jar "$sdk/Apps/cli-3.0.8-jar-with-dependencies.jar" --globalVersion 3.0.8 \
    -certpassword 123456789 -validate -invoice "$1" 2>&1
}

printf 'rule\tdocument\tsigned\tsdk result\tsdk findings\tsandbox http\tsandbox status\tsandbox errors\tsandbox warnings\n' >"$results"
for rule_dir in "$documents"/*/; do
  rule="$(basename "$rule_dir")"
  for document in "$rule_dir"*.json; do
    name="$(basename "$document" .json)"
    xml="$out/$rule--$name.xml"
    if ! sign_error="$(cd "$here/$library" && php -d error_reporting=E_ALL sign.php "$document" "$xml" 2>&1)"; then
      printf '%s\t%s\tno: %s\t-\t-\t-\t-\t-\t-\n' "$rule" "$name" "$(echo "$sign_error" | head -1 | cut -c1-160)" >>"$results"
      continue
    fi
    sdk_log="$(validate_with_sdk "$xml" || true)"
    sdk_result="$(echo "$sdk_log" | sed -n 's/.*GLOBAL VALIDATION RESULT = //p' | tr -d ' ')"
    sdk_findings="$(echo "$sdk_log" | sed -n 's/.*CODE : \([^,]*\),.*/\1/p' | sort -u | paste -sd ' ' -)"
    sandbox="$(cd "$here/khaledhajsalem" && php check-sandbox.php "$xml")"
    printf '%s\t%s\tyes\t%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$name" "${sdk_result:-?}" "${sdk_findings:--}" \
      "$(echo "$sandbox" | jq -r '.http')" "$(echo "$sandbox" | jq -r '.status // "-"')" \
      "$(echo "$sandbox" | jq -r '[.errors[] | split(":")[0]] | unique | join(" ") | if . == "" then "-" else . end')" \
      "$(echo "$sandbox" | jq -r '[.warnings[] | split(":")[0]] | unique | join(" ") | if . == "" then "-" else . end')" >>"$results"
  done
done
column -t -s $'\t' "$results"
