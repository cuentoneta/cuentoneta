import * as z from 'zod/mini';

// Valida que el valor sea un objeto, pero no su estructura interna, y le asigna el tipo `T` sin
// verificarlo. Cuándo usarlo y cuándo no: `.claude/references/domain-model.md`, sección "Validación
// en runtime (Zod)".
export const opaqueDomainObject = <T>() => z.custom<T>((value) => value !== null && typeof value === 'object');
