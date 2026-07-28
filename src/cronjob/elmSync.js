import prisma from "../database/db.js";
import elmAxios from "./elmAxios.js";
import cron from "node-cron";

export async function syncElmLookups() {
    console.log('⏰ [Cron Task] Starting Tawseel ELM Lookup Data Sync...');

    try {
        console.log('📡 Fetching lookup lists from Tawseel APIs...');

        // 1. Fetch lookups in parallel
        const [regionsResponse, carTypesResponse, identityTypesResponse] = await Promise.all([
            elmAxios.get('external/api/lookup/regions-list'),
            elmAxios.get('external/api/lookup/car-types-list'),
            elmAxios.get('external/api/lookup/identity-types-list')
        ]);

        const regions = regionsResponse.data?.data;
        const carTypes = carTypesResponse.data?.data;
        const identityTypes = identityTypesResponse.data?.data;

        // 2. Sync Region Table
        if (Array.isArray(regions)) {
            console.log(`💾 Syncing ${regions.length} regions to DB...`);
            for (const region of regions) {
                await prisma.elmRegion.upsert({
                    where: { id: region.id },
                    update: { nameEn: region.nameEn, nameAr: region.nameAr },
                    create: { id: region.id, nameEn: region.nameEn, nameAr: region.nameAr }
                });
            }
        }

        // 3. Sync Car Types
        if (Array.isArray(carTypes)) {
            console.log(`💾 Syncing ${carTypes.length} car types to DB...`);
            for (const car of carTypes) {
                await prisma.elmCarType.upsert({
                    where: { id: car.id },
                    update: { nameEn: car.nameEn, nameAr: car.nameAr },
                    create: { id: car.id, nameEn: car.nameEn, nameAr: car.nameAr }
                });
            }
        }

        // 4. Sync Identity Types
        if (Array.isArray(identityTypes)) {
            console.log(`💾 Syncing ${identityTypes.length} identity types to DB...`);
            for (const idType of identityTypes) {
                await prisma.elmIdentityType.upsert({
                    where: { id: idType.id },
                    update: { nameEn: idType.nameEn, nameAr: idType.nameAr },
                    create: { id: idType.id, nameEn: idType.nameEn, nameAr: idType.nameAr }
                });
            }
        }

        console.log('🎉 [Cron Task] All Tawseel ELM Lookup Data successfully synced.');
    } catch (error) {
        const apiError = error.response?.data ? JSON.stringify(error.response.data) : error.message;
        console.error('❌ [Cron Task] Error syncing ELM lookup data:', apiError);
    }
}

// ⏳ Schedule to run every day at 02:00 AM
cron.schedule('0 2 * * *', () => {
    syncElmLookups();
});
console.log("📅 Tawseel lookup synchronization cron job scheduled for 02:00 AM daily.");

// 🛑 FIXED CRASH IN IMAGE: Changed 'db.Region' to 'prisma.elmRegion'
(async () => {
    try {
        const count = await prisma.elmRegion.count();
        if (count === 0) {
            console.log("ℹ️ Database lookups are completely empty. Triggering an immediate first-time sync...");
            await syncElmLookups();
        } else {
            console.log("✅ Database already has lookup data. Relying on daily Cron schedule.");
        }
    } catch (error) {
        console.error("❌ Failed to run initial Tawseel startup check:", error.message);
    }
})();