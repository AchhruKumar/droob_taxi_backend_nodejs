// import { PrismaClient } from '@prisma/client';
import 'dotenv/config'
import generateSnowflakeID from '#utils/snowflake.cjs';
import { PrismaClient,Prisma as Prism} from '../generated/prisma/index.js';
import { PrismaPg } from '@prisma/adapter-pg'

const connectionString = `${process.env.DATABASE_URL}`
console.log('connectionString :',connectionString)
const adapter = new PrismaPg({ connectionString, ssl: { rejectUnauthorized: false } });

const prisma = new PrismaClient({
  log: ['query', 'info', 'warn', 'error'],
  transactionOptions: {
    maxWait: 120000,
    timeout: 120000
  },
  adapter,
}).$extends({
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        // 👇 Handle ID auto-generation
        if (operation === "create") {
          args.data = assignIDs(args.data);
        }

        if (operation === "createMany") {
          if (Array.isArray(args.data)) {
            args.data = args.data.map(assignIDs);
          } else if (Array.isArray(args.data?.data)) {
            args.data.data = args.data.data.map(assignIDs);
          }
        }

        if (model === "Roles" && operation === "update") {
          const roleId = args.where.id;
          const newName = args.data.name;
          // cross-update logic here if needed
        }

        // 👇 Run query + timing
        const start = Date.now();
        const result = await query(args);
        const end = Date.now();

        console.log(`Query ${model}.${operation} took ${end - start}ms`);
        return result;
      }
    }
  }
});

/**
 * Recursively assigns IDs to objects with `create`
 * @param {Object} data - The input object from Prisma
 * @returns {Object} The modified data with assigned IDs
 */
function assignIDs(data) {
  if (!data) return data;

  // Assign an ID if missing
  if (!data.id) {
    data.id = generateSnowflakeID();
  }

  // Check for nested `create` objects and assign IDs
  for (const key in data) {
    if (data[key] && typeof data[key] === "object") {
      if (data[key].create) {
        data[key].create = assignIDs(data[key].create);
      }
    }
  }

  return data;
}

// export const d2 = (v) => new Prism.Decimal(v).toDecimalPlaces(2);

export const d2 = (v, fallback = 0) => {
  const n = Number(v);

  if (!Number.isFinite(n)) {
    return new Prism.Decimal(fallback).toDecimalPlaces(2);
  }

  return new Prism.Decimal(n).toDecimalPlaces(2);
};

export default prisma;