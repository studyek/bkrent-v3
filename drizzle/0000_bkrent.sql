CREATE TABLE rooms (id TEXT PRIMARY KEY, secret TEXT NOT NULL, title TEXT NOT NULL, pickup TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE orders (id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms(id), customer TEXT NOT NULL, alias TEXT NOT NULL, product TEXT NOT NULL, duration INTEGER NOT NULL, fee INTEGER NOT NULL, deposit INTEGER NOT NULL, status TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, due INTEGER);
--> statement-breakpoint
CREATE INDEX orders_room_product ON orders(room, product, status);
--> statement-breakpoint
CREATE INDEX orders_room_customer ON orders(room, customer, created);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS v2_sessions (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
