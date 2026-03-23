import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';

const OCR_URL = (env.OCR_SERVICE_URL ?? 'http://localhost:3001').replace(/\/$/, '');

async function proxyRequest(request: Request, path: string): Promise<Response> {
	const url = `${OCR_URL}/${path}`;

	const headers = new Headers();
	const contentType = request.headers.get('content-type');
	if (contentType) headers.set('content-type', contentType);

	let body: BodyInit | null = null;
	if (request.method !== 'GET' && request.method !== 'HEAD') {
		body = await request.arrayBuffer();
	}

	try {
		const upstream = await fetch(url, {
			method: request.method,
			headers,
			body,
		});

		const responseBody = await upstream.text();
		return new Response(responseBody, {
			status: upstream.status,
			headers: {
				'content-type': upstream.headers.get('content-type') ?? 'application/json',
			},
		});
	} catch (err: any) {
		throw error(502, `OCR service unavailable: ${err.message}`);
	}
}

export const GET: RequestHandler = ({ request, params }) =>
	proxyRequest(request, params.path);

export const POST: RequestHandler = ({ request, params }) =>
	proxyRequest(request, params.path);

export const DELETE: RequestHandler = ({ request, params }) =>
	proxyRequest(request, params.path);

export const PATCH: RequestHandler = ({ request, params }) =>
	proxyRequest(request, params.path);
