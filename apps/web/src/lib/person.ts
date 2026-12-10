/** "Asha Verma" becomes "AV". Up to two letters. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

/** A stable number from a name, so a person always gets the same avatar colour. */
export function nameHash(name: string): number {
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.codePointAt(0)!) >>> 0
  return hash
}

/** "CSE" and "IT" stay as they are; "CIVIL" becomes "Civil". */
export function departmentShortName(code: string): string {
  return code.length <= 3 ? code : code.charAt(0) + code.slice(1).toLowerCase()
}
