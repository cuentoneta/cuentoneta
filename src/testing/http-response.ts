import type { HttpTestingController } from '@angular/common/http/testing';
import type { Observable } from 'rxjs';

// El DTO que el endpoint emite para un valor de dominio es su serialización JSON: los brands y los
// métodos se pierden, y las claves `undefined` desaparecen. Se deriva del canon en vez de escribir un
// objeto paralelo a mano.
export function toDto<T>(value: unknown): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

// Responde con `body` la request que `source` hace a `path`. Se suscribe antes de responder, que es el
// orden que el cliente de test necesita. La promesa rechaza con el error del observable, así que un
// parse fallido del provider se afirma con `rejects`.
export function respondWith<T>(
	http: HttpTestingController,
	source: Observable<T>,
	path: string,
	body: object,
): Promise<T> {
	const result = new Promise<T>((resolve, reject) => {
		source.subscribe({ next: resolve, error: reject });
	});
	http.expectOne(path).flush(body);
	return result;
}
