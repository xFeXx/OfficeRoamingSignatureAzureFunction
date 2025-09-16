// ★★★ ERSETZE DIE GUIDs DURCH EURE ECHTEN GRUPPEN-IDs ★★★
export const GROUPS = {
  LESKER:     "00000000-0000-0000-0000-000000000001", // Gruppe "Lesker"
  MOERS:      "00000000-0000-0000-0000-000000000002", // Gruppe "40_Moers"
  ISSERSTEDT: "00000000-0000-0000-0000-000000000003"  // Gruppe "Isserstedt"
};

export function decideTemplateName(groupIds) {
  if (groupIds.has(GROUPS.LESKER) || groupIds.has(GROUPS.MOERS)) {
    return { name: "signature-lesker.html", label: "Lesker" };
  }
  if (groupIds.has(GROUPS.ISSERSTEDT)) {
    return { name: "signature-isserstedt.html", label: "Isserstedt" };
  }
  return { name: "signature-default.html", label: "Default" };
}