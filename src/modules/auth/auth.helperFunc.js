import { redis } from "../../database/redis.js";
import prisma from "../../database/db.js";

const CACHE_TTL = 3600; 

// Function to get Role ID by name
const getRoleIdByName = async (name) => {
    console.time('getRoleIdByName Time'); // Start measuring the total time for getRoleIdByName function

    try {
        // Check if the role ID is cached in Redis
        console.time('Cache Check Time'); // Start measuring the cache check time

        const cachedRoleId = await redis.get(`role_id:${name}`);
        
        console.timeEnd('Cache Check Time'); // End measuring the cache check time

        if (cachedRoleId) {
            // If cached, return the role ID immediately
            console.log("Cache hit for role_id:", name);
            console.timeEnd('getRoleIdByName Time'); // End measuring the total time
            return cachedRoleId;
        }
        
        // If not cached, query the database
        console.time('Database Query Time'); // Start measuring the database query time

        const role = await prisma.roles.findUnique({
            where: {
                name: name
            }
        });
        
        console.timeEnd('Database Query Time'); // End measuring the database query time

        if (role) {
            // Cache the role ID in Redis for future use
            console.time('Redis Cache Set Time'); // Start measuring the Redis set time

            await redis.setex(`role_id:${name}`, CACHE_TTL, role.id);

            console.timeEnd('Redis Cache Set Time'); // End measuring the Redis set time
            console.timeEnd('getRoleIdByName Time'); // End measuring the total time
            return role.id;
        }
        
        throw new Error("Role not found");
    } catch (error) {
        console.timeEnd('getRoleIdByName Time'); // Ensure the total time is ended even if there is an error
        console.error('Error occurred while fetching role ID:', error.message);
        throw error;
    }
};


// Function to get Role by ID
const getRoleById = async (id) => { 
    try {
        // Check if the role data is cached in Redis
        const cachedRole = await redis.get(`role:${id}`);
        
        if (cachedRole) {
            // If cached, parse the JSON and return it
            return JSON.parse(cachedRole);
        }
        
        // If not cached, query the database
        const role = await prisma.roles.findUnique({
            where: {
                id: id
            }
        });
        
        if (role) {
            // Cache the role data in Redis for future use
            await redis.setex(`role:${id}`, CACHE_TTL, JSON.stringify(role));
            return role;
        }
        
        throw new Error("Role not found");
    } catch (error) {
        throw error;
    }
}

export { getRoleIdByName, getRoleById };