import * as z from 'zod/mini';

// Valida que el valor sea un objeto, pero no su estructura interna. Es para los tipos de dominio
// anémicos anidados en el DTO de otro módulo: su contrato de wire es responsabilidad de su propio
// módulo, no del que los transporta.
export const opaqueDomainObject = <T>() => z.custom<T>((value) => value !== null && typeof value === 'object');
