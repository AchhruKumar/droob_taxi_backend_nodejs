import prisma from "../database/db.js";
import elmAxios from "../utils/elmAxios.js";

export async function syncElmLookups() {
    console.log('⏰ Starting Tawseel ELM Lookup Data Sync logic...');

    try {
        console.log('📡 Fetching lookup lists from Tawseel APIs...');

        // Fetch lookups in parallel
        const [regionsResponse, carTypesResponse, identityTypesResponse] = await Promise.all([
            elmAxios.get('external/api/lookup/regions-list'),
            elmAxios.get('external/api/lookup/car-types-list'),
            elmAxios.get('external/api/lookup/identity-types-list')
        ]);

        const regions = regionsResponse.data?.data;
        const carTypes = carTypesResponse.data?.data;
        const identityTypes = identityTypesResponse.data?.data;

        // Sync Region Table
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

        // Sync Car Types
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

        // Sync Identity Types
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

        console.log('🎉 Tawseel ELM Lookup Data logic executed successfully.');
    } catch (error) {
        const apiError = error.response?.data ? JSON.stringify(error.response.data) : error.message;
        console.error('❌ Error in syncElmLookups logic:', apiError);
    }
}