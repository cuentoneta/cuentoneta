// Si `earlier` aparece antes que `later` en el orden del documento. Sirve para afirmar el orden en que
// una plantilla pinta sus partes sin recorrer el árbol, que las queries de Testing Library no exponen.
export function precedes(earlier: Node, later: Node): boolean {
	return Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);
}
