import bcrypt from "bcrypt";
import { db, migrate } from "./db.js";
await migrate();
const { rows } = await db.query(
  "INSERT INTO users(name,email,password_hash) VALUES('Maya Patel','maya@example.com',$1) ON CONFLICT DO NOTHING RETURNING id",
  [await bcrypt.hash("DemoOnly42!", 12)],
);
if (rows.length) {
  await db.query(
    `INSERT INTO readings(owner,day,slot,value)
 SELECT $1,(now() at time zone 'UTC')::date-d,s,
 (ARRAY[92,138,116,127])[s+1]+round(12*sin(d*1.7+s*d))::int
 FROM generate_series(0,62) d CROSS JOIN generate_series(0,3) s WHERE d>0 OR s<3`,
    [rows[0].id],
  );
}
await db.end();
