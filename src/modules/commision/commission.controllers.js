import errorCodes from "#utils/errorCodes.js";
import successCodes from "#utils/successCodes.js";
import responseHandler from "#utils/responseHandler.js";
import prisma from "../../database/db.js";
import handleZodErrors from "#utils/errorHandler.js";

const getCommissonValues = async (req, res) => {
    try {

        const commission = await prisma.commission.findFirst({});
        return responseHandler.success(res, commission, successCodes.COMMISSION_FETCH_SUCCESS.message);
    } catch (error) {
        return handleZodErrors(res, error);
    }
}

const updateCommissionValue = async (req, res) => {
  try {
    const { standard, scheduled, sharing, manual, cancellationCharge,maxSurgeMultiplier,normalPeakCommision,specialPeakCommision } = req.body;

    const payload = {};
    if (typeof standard !== 'undefined') payload.standard = standard;
    if (typeof scheduled !== 'undefined') payload.scheduled = scheduled;
    if (typeof sharing !== 'undefined') payload.sharing = sharing;
    if (typeof manual !== 'undefined') payload.manual = manual;
    if (typeof maxSurgeMultiplier !== 'undefined') payload.maxSurgeMultiplier = maxSurgeMultiplier;
    if (typeof cancellationCharge !== 'undefined') payload.cancellationCharge = cancellationCharge;
    if (typeof normalPeakCommision !== 'undefined') payload.normalPeakCommision = normalPeakCommision;
    if (typeof specialPeakCommision !== 'undefined') payload.specialPeakCommision = specialPeakCommision;

    const existing = await prisma.commission.findFirst({
      orderBy: { createdAt: 'desc' },
    });

    let result;
    if (existing) {
      result = await prisma.commission.update({
        where: { id: existing.id },
        data: payload,
      });
    } else {
      // When creating a new row and any field is missing, default it to 0
      result = await prisma.commission.create({
        data: {
          standard: payload.standard ?? 0,
          scheduled: payload.scheduled ?? 0,
          sharing: payload.sharing ?? 0,
          manual: payload.manual ?? 0,
          maxSurgeMultiplier: payload.maxSurgeMultiplier ?? 0,
          cancellationCharge: payload.cancellationCharge ?? 0,
          normalPeakCommision:payload.normalPeakCommision ?? 0,
          specialPeakCommision:payload.specialPeakCommision ?? 0,
        },
      });
    }

    return responseHandler.success(res, result, successCodes.COMMISSION_UPDATED.message);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

export default {
    getCommissonValues,
    updateCommissionValue
}