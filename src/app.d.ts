import type { User } from '$lib/server/db/schema';

export type ClientUser = Omit<User, 'passwordHash'>;

declare global {
	namespace App {
		interface Locals {
			user: ClientUser | null;
			sessionId: string | null;
		}
		interface PageData {
			user?: ClientUser | null;
		}
	}
}

export {};
