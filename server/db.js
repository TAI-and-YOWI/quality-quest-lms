import pg from 'pg';
export const databaseUrl = (direct) => (direct && (process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING)) || process.env.DATABASE_URL || process.env.POSTGRES_URL;
export const makePool = (direct) => { const connectionString = databaseUrl(direct); if (!connectionString) throw new Error('DATABASE_URL is not set'); return new pg.Pool({ connectionString, max: 3 }); };
