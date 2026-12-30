import type { HttpTestingController } from '@angular/common/http/testing';
import type { Observable } from 'rxjs';

// El DTO de wire es la serialización JSON del valor de dominio: los brands se pierden, las claves
// `undefined` desaparecen y queda el shape plano que el endpoint emite. Se deriva del canon en vez de
// escribir un objeto paralelo a mano.
export function toWire<T>(value: unknown): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

// Se suscribe antes de responder, que es el orden que el cliente de test necesita. La promesa
// rechaza con el error del observable, así que un parse fallido del provider se afirma con `rejects`.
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
