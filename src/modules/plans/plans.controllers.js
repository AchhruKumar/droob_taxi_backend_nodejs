import errorCodes from "#utils/errorCodes.js";
import successCodes from "#utils/successCodes.js";
import responseHandler from "#utils/responseHandler.js";
import prisma from "../../database/db.js";
import handleZodErrors from "#utils/errorHandler.js";
import plansValidations from "./plans.validations.js";
import dayjs from "dayjs";

// // Create subscription plan
// const createSubscriptionPlan = async (req, res) => {
//   try {
//     const validatedData = plansValidations.subscriptionPlanSchema.parse(req.body);

//     const existingPlan = await prisma.subscriptionPlans.findUnique({
//       where: { name: validatedData.name },
//     });

//     if (existingPlan) {
//       return responseHandler.error(res, errorCodes.SUBSCRIPTION_PLAN_ALREADY_EXISTS);
//     }

//     const plan = await prisma.subscriptionPlans.create({
//       data: validatedData,
//     });

//     return responseHandler.success(res, plan, successCodes.SUBSCRIPTION_PLAN_CREATED);
//   } catch (error) {
//     console.log("Create Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

// // Update subscription plan
// const updateSubscriptionPlan = async (req, res) => {
//   try {
//     const planId = BigInt(req.params.id);
//     const validatedData = plansValidations.subscriptionPlanSchema.parse(req.body);

//     const plan = await prisma.subscriptionPlans.findUnique({ where: { id: planId } });

//     if (!plan) {
//       return responseHandler.error(res, errorCodes.SUBSCRIPTION_PLAN_NOT_FOUND);
//     }

//     const updatedPlan = await prisma.subscriptionPlans.update({
//       where: { id: planId },
//       data: validatedData,
//     });

//     return responseHandler.success(res, updatedPlan, successCodes.SUBSCRIPTION_PLAN_UPDATED);
//   } catch (error) {
//     console.log("Update Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

// const deleteSubscriptionPlan = async (req, res) => {
//   try {
//     const planId = BigInt(req.params.id);

//     // Check if the plan exists
//     const plan = await prisma.subscriptionPlans.findUnique({
//       where: { id: planId },
//     });

//     if (!plan) {
//       return responseHandler.error(res, errorCodes.SUBSCRIPTION_PLAN_NOT_FOUND);
//     }

//     // Check if any user is currently subscribed to this plan
//     const activeSubscriptions = await prisma.userSubscription.count({
//       where: { planId },
//     });

//     if (activeSubscriptions > 0) {
//       return responseHandler.error(
//         res,
//         errorCodes.SUBSCRIPTION_PLAN_IN_USE_DELETION_NOT_ALLOWED
//       );
//     }

//     // Delete the plan
//     await prisma.subscriptionPlans.delete({
//       where: { id: planId },
//     });

//     return responseHandler.success(
//       res,
//       null,
//       successCodes.SUBSCRIPTION_PLAN_DELETED
//     );
//   } catch (error) {
//     console.error("Error deleting subscription plan:", error);
//     return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
//   }
// };

// // Get all subscription plans with pagination
// const getAllSubscriptionPlan = async (req, res) => {
//   try {
//     const page = parseInt(req.query.page) || 1;       // default page 1
//     const limit = parseInt(req.query.limit) || 10;    // default 10 items per page
//     const skip = (page - 1) * limit;

//     const [plans, total] = await prisma.$transaction([
//       prisma.subscriptionPlans.findMany({
//         skip,
//         take: limit,
//         orderBy: { createdAt: 'desc' },
//       }),
//       prisma.subscriptionPlans.count(),
//     ]);

//     const totalPages = Math.ceil(total / limit);

//     return responseHandler.success(
//       res,
//       {
//         plans,
//         total,
//         page,
//         limit,
//         totalPages,
//       },
//       successCodes.SUBSCRIPTION_PLANS_FETCHED
//     );
//   } catch (error) {
//     console.log("Fetch All Error:", error);
//     return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
//   }
// };

// const getSubscriptionPlan = async (req, res) => {
//   try {
//     const page = parseInt(req.query.page) || 1;       // default page 1
//     const limit = parseInt(req.query.limit) || 10;    // default 10 items per page
//     const skip = (page - 1) * limit;

//     const [plans, total] = await prisma.$transaction([
//       prisma.subscriptionPlans.findMany({
//         where: {
//           isActive: true,
//           isPublic: true
//         },
//         skip,
//         take: limit,
//         orderBy: { createdAt: 'desc' },
//       }),
//       prisma.subscriptionPlans.count({
//         where: {
//           isActive: true,
//           isPublic: true
//         }
//       }),
//     ]);

//     const totalPages = Math.ceil(total / limit);

//     return responseHandler.success(
//       res,
//       {
//         plans,
//         total,
//         page,
//         limit,
//         totalPages,
//       },
//       successCodes.SUBSCRIPTION_PLANS_FETCHED
//     );
//   } catch (error) {
//     console.log("Fetch All Error:", error);
//     return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
//   }
// };

// // Get subscription plan by ID (single plan)
// const getSubscriptionPlanByID = async (req, res) => {
//   try {
//     const planId = BigInt(req.params.id);

//     const plan = await prisma.subscriptionPlans.findUnique({
//       where: { id: planId },
//     });

//     if (!plan) {
//       return responseHandler.error(res, errorCodes.SUBSCRIPTION_PLAN_NOT_FOUND);
//     }

//     return responseHandler.success(res, plan, successCodes.SUBSCRIPTION_PLAN_FETCHED);
//   } catch (error) {
//     console.log("Fetch Error:", error);
//     return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
//   }
// };

const createSubscriptionPlan = async (req, res) => {
  try {
    const validatedData = plansValidations.subscriptionPlanSchema.parse(
      req.body,
    );

    /* ===============================
       1️⃣ DUPLICATE CHECK (BY TRANSLATION)
    =============================== */
    const existingPlan = await prisma.subscriptionPlanTranslation.findFirst({
      where: {
        language: "en",
        name: validatedData.translations[0].name,
      },
    });

    if (existingPlan) {
      return responseHandler.error(
        res,
        errorCodes.SUBSCRIPTION_PLAN_ALREADY_EXISTS,
      );
    }

    /* ===============================
       2️⃣ CREATE PLAN + TRANSLATIONS
    =============================== */
    const plan = await prisma.subscriptionPlans.create({
      data: {
        durationType: validatedData.durationType,
        duration: validatedData.duration,
        price: validatedData.price,
        isActive: validatedData.isActive,
        isPublic: validatedData.isPublic,

        subscriptionPlanTranslations: {
          createMany: {
            data: validatedData.translations.map((t) => ({
              language: t.languageCode,
              name: t.name,
              description: t.description,
            })),
          },
        },
      },
      include: {
        subscriptionPlanTranslations: true,
      },
    });

    /* ===============================
       3️⃣ NON-BREAKING RESPONSE
    =============================== */
    const defaultTranslation =
      plan.subscriptionPlanTranslations.find((t) => t.language === "en") ||
      plan.subscriptionPlanTranslations[0];

    return responseHandler.success(
      res,
      {
        ...plan,
        name: defaultTranslation?.name ?? null,
        description: defaultTranslation?.description ?? null,
      },
      successCodes.SUBSCRIPTION_PLAN_CREATED,
    );
  } catch (error) {
    console.log("Create Error:", error);
    return handleZodErrors(res, error);
  }
};

const updateSubscriptionPlan = async (req, res) => {
  try {
    const planId = BigInt(req.params.id);
    const validatedData = plansValidations.subscriptionPlanSchema.parse(
      req.body,
    );

    const plan = await prisma.subscriptionPlans.findUnique({
      where: { id: planId },
    });

    if (!plan) {
      return responseHandler.error(res, errorCodes.SUBSCRIPTION_PLAN_NOT_FOUND);
    }

    const updatedPlan = await prisma.$transaction(async (tx) => {
      const basePlan = await tx.subscriptionPlans.update({
        where: { id: planId },
        data: {
          durationType: validatedData.durationType,
          duration: validatedData.duration,
          price: validatedData.price,
          isActive: validatedData.isActive,
          isPublic: validatedData.isPublic,
        },
      });

      for (const t of validatedData.translations) {
        await tx.subscriptionPlanTranslation.upsert({
          where: {
            planId_language: {
              planId,
              language: t.languageCode,
            },
          },
          update: {
            name: t.name,
            description: t.description,
          },
          create: {
            planId,
            language: t.languageCode,
            name: t.name,
            description: t.description,
          },
        });
      }

      return tx.subscriptionPlans.findUnique({
        where: { id: planId },
        include: { subscriptionPlanTranslations: true },
      });
    });

    const defaultTranslation =
      updatedPlan.subscriptionPlanTranslations.find(
        (t) => t.language === "en",
      ) || updatedPlan.subscriptionPlanTranslations[0];

    return responseHandler.success(
      res,
      {
        ...updatedPlan,
        name: defaultTranslation?.name ?? null,
        description: defaultTranslation?.description ?? null,
      },
      successCodes.SUBSCRIPTION_PLAN_UPDATED,
    );
  } catch (error) {
    console.log("Update Error:", error);
    return handleZodErrors(res, error);
  }
};

const getAllSubscriptionPlan = async (req, res) => {
  try {
    const lang = res.locals.lang || "en";
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const [plans, total] = await prisma.$transaction([
      prisma.subscriptionPlans.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: { subscriptionPlanTranslations: true },
      }),
      prisma.subscriptionPlans.count(),
    ]);

    const formattedPlans = plans.map((p) => {
      const t =
        p.subscriptionPlanTranslations.find((x) => x.language === lang) ||
        p.subscriptionPlanTranslations.find((x) => x.language === "en") ||
        p.subscriptionPlanTranslations[0];

      return {
        ...p,
        name: t?.name ?? null,
        description: t?.description ?? null,
      };
    });

    return responseHandler.success(
      res,
      {
        plans: formattedPlans,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
      successCodes.SUBSCRIPTION_PLANS_FETCHED,
    );
  } catch (error) {
    console.log("Fetch All Error:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getSubscriptionPlanByID = async (req, res) => {
  try {
    const planId = BigInt(req.params.id);
    const lang = res.locals.lang || "en";

    const plan = await prisma.subscriptionPlans.findUnique({
      where: { id: planId },
      include: { subscriptionPlanTranslations: true },
    });

    if (!plan) {
      return responseHandler.error(res, errorCodes.SUBSCRIPTION_PLAN_NOT_FOUND);
    }

    const t =
      plan.subscriptionPlanTranslations.find((x) => x.language === lang) ||
      plan.subscriptionPlanTranslations.find((x) => x.language === "en") ||
      plan.subscriptionPlanTranslations[0];

    return responseHandler.success(
      res,
      {
        ...plan,
        name: t?.name ?? null,
        description: t?.description ?? null,
      },
      successCodes.SUBSCRIPTION_PLAN_FETCHED,
    );
  } catch (error) {
    console.log("Fetch Error:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const deleteSubscriptionPlan = async (req, res) => {
  try {
    const planId = BigInt(req.params.id);

    // Check if the plan exists
    const plan = await prisma.subscriptionPlans.findUnique({
      where: { id: planId },
    });

    if (!plan) {
      return responseHandler.error(res, errorCodes.SUBSCRIPTION_PLAN_NOT_FOUND);
    }

    // Check if any user is currently subscribed to this plan
    const activeSubscriptions = await prisma.userSubscription.count({
      where: { planId },
    });

    if (activeSubscriptions > 0) {
      return responseHandler.error(
        res,
        errorCodes.SUBSCRIPTION_PLAN_IN_USE_DELETION_NOT_ALLOWED,
      );
    }

    // Delete the plan
    await prisma.subscriptionPlans.delete({
      where: { id: planId },
    });

    return responseHandler.success(
      res,
      null,
      successCodes.SUBSCRIPTION_PLAN_DELETED,
    );
  } catch (error) {
    console.error("Error deleting subscription plan:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

const getSubscriptionPlan = async (req, res) => {
  try {
    const lang = res.locals.lang || "en";

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const [plans, total] = await prisma.$transaction([
      prisma.subscriptionPlans.findMany({
        where: {
          isActive: true,
          isPublic: true,
        },
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          subscriptionPlanTranslations: true,
        },
      }),
      prisma.subscriptionPlans.count({
        where: {
          isActive: true,
          isPublic: true,
        },
      }),
    ]);

    const formattedPlans = plans.map((plan) => {
      const translation =
        plan.subscriptionPlanTranslations.find((t) => t.language === lang) ||
        plan.subscriptionPlanTranslations.find((t) => t.language === "en") ||
        plan.subscriptionPlanTranslations[0] ||
        null;

      return {
        ...plan, // 👈 response unchanged
        name: translation?.name ?? null,
        description: translation?.description ?? null,
      };
    });

    const totalPages = Math.ceil(total / limit);

    return responseHandler.success(
      res,
      {
        plans: formattedPlans,
        total,
        page,
        limit,
        totalPages,
      },
      successCodes.SUBSCRIPTION_PLANS_FETCHED,
    );
  } catch (error) {
    console.log("Fetch All Error:", error);
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR);
  }
};

// // 🔹 Create Top-up Plan
// const createtopupPlan = async (req, res) => {
//   try {
//     const validatedData = plansValidations.topupPlanSchema.parse(req.body);

//     const existingPlan = await prisma.topUpPlans.findUnique({
//       where: { name: validatedData.name },
//     });

//     if (existingPlan) {
//       return responseHandler.error(res, errorCodes.TOPUP_PLAN_ALREADY_EXISTS);
//     }

//     const plan = await prisma.topUpPlans.create({
//       data: validatedData,
//     });

//     return responseHandler.success(res, plan, successCodes.TOPUP_PLAN_CREATED);
//   } catch (error) {
//     console.log("Create Topup Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

// // 🔹 Update Top-up Plan
// const updatetopupPlan = async (req, res) => {
//   try {
//     const id = BigInt(req.params.id);
//     const validatedData = plansValidations.updateTopupPlanSchema.parse(req.body);

//     const existingPlan = await prisma.topUpPlans.findUnique({ where: { id } });
//     if (!existingPlan) {
//       return responseHandler.error(res, errorCodes.TOPUP_PLAN_NOT_FOUND);
//     }

//     const updatedPlan = await prisma.topUpPlans.update({
//       where: { id },
//       data: validatedData,
//     });

//     return responseHandler.success(res, updatedPlan, successCodes.TOPUP_PLAN_UPDATED);
//   } catch (error) {
//     console.log("Update Topup Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

// // 🔹 Delete Top-up Plan
// const deletetopupPlan = async (req, res) => {
//   try {
//     const id = BigInt(req.params.id);

//     const existingPlan = await prisma.topUpPlans.findUnique({ where: { id } });
//     if (!existingPlan) {
//       return responseHandler.error(res, errorCodes.TOPUP_PLAN_NOT_FOUND);
//     }

//     const userSubscribed = await prisma.userTopUp.count({
//       where: { planId: id },
//     });

//     if (userSubscribed > 0) {
//       return responseHandler.error(res, errorCodes.TOPUP_PLAN_IN_USE);
//     }

//     await prisma.topUpPlans.delete({ where: { id } });

//     return responseHandler.success(res, null, successCodes.TOPUP_PLAN_DELETED);
//   } catch (error) {
//     console.log("Delete Topup Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

// // 🔹 Get All Top-up Plans (Paginated)
// const getAlltopupPlan = async (req, res) => {
//   try {
//     const { page = 1, limit = 10, search, isActive, isPublic, type } = req.query;
//     const pageNum = Number(page);
//     const limitNum = Number(limit);

//     const whereClause = {};

//     if (search) {
//       whereClause.name = { contains: search, mode: "insensitive" };
//     }

//     if (isActive !== undefined) {
//       whereClause.isActive = isActive === "true";
//     }

//     if (isPublic !== undefined) {
//       whereClause.isPublic = isPublic === "true";
//     }

//     if (type !== undefined) {
//       whereClause.type = type;
//     }

//     const [data, total] = await Promise.all([
//       prisma.topUpPlans.findMany({
//         where: whereClause,
//         skip: (pageNum - 1) * limitNum,
//         take: limitNum,
//         orderBy: { id: "desc" },
//       }),
//       prisma.topUpPlans.count({ where: whereClause }),
//     ]);

//     const totalPages = Math.ceil(total / limitNum);

//     return responseHandler.success(
//       res,
//       { plans: data, total, page: pageNum, limit: limitNum, totalPages },
//       successCodes.TOPUP_PLAN_FETCHED
//     );
//   } catch (error) {
//     console.log("Get All Topup Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

// const gettopupPlan = async (req, res) => {
//   try {
//     // Pagination
//     const page = parseInt(req.query.page) || 1;
//     const limit = parseInt(req.query.limit) || 10;
//     const skip = (page - 1) * limit;

//     // Extract type filter (optional)
//     const { type } = req.query;

//     // Build dynamic where condition
//     const where = {
//       isActive: true,
//       isPublic: true,
//       ...(type ? { type } : {})  // only apply filter if type is provided
//     };

//     const [plans, total] = await Promise.all([
//       prisma.topUpPlans.findMany({
//         where,
//         orderBy: { id: "desc" },
//         skip,
//         take: limit,
//       }),
//       prisma.topUpPlans.count({ where }),
//     ]);

//     const totalPages = Math.ceil(total / limit);

//     return responseHandler.success(
//       res,
//       {
//         plans,
//         pagination: {
//           page,
//           limit,
//           total,
//           totalPages
//         }
//       },
//       successCodes.TOPUP_PLAN_FETCHED
//     );

//   } catch (error) {
//     console.log("Get Public Topup Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

// const gettopupPlanByID = async (req, res) => {
//   try {
//     const id = BigInt(req.params.id);

//     const plan = await prisma.topUpPlans.findUnique({ where: { id } });
//     if (!plan) {
//       return responseHandler.error(res, errorCodes.TOPUP_PLAN_NOT_FOUND);
//     }

//     return responseHandler.success(res, plan, successCodes.TOPUP_PLAN_FETCHED);
//   } catch (error) {
//     console.log("Get Topup by ID Error:", error);
//     return handleZodErrors(res, error);
//   }
// };

const createtopupPlan = async (req, res) => {
  try {
    const validatedData = plansValidations.topupPlanSchema.parse(req.body);

    /* ===============================
       1️⃣ DUPLICATE CHECK (TRANSLATION)
    =============================== */
    const existing = await prisma.topUpPlanTranslation.findFirst({
      where: {
        language: "en",
        name: validatedData.translations[0].name,
      },
    });

    if (existing) {
      return responseHandler.error(res, errorCodes.TOPUP_PLAN_ALREADY_EXISTS);
    }

    /* ===============================
       2️⃣ CREATE PLAN + TRANSLATIONS
    =============================== */
    const plan = await prisma.topUpPlans.create({
      data: {
        type: validatedData.type,
        durationType: validatedData.durationType,
        duration: validatedData.duration,
        price: validatedData.price,
        rideCount: validatedData.rideCount,
        isActive: validatedData.isActive,
        isPublic: validatedData.isPublic,

        topUpPlanTranslations: {
          createMany: {
            data: validatedData.translations.map((t) => ({
              language: t.languageCode,
              name: t.name,
              description: t.description,
            })),
          },
        },
      },
      include: {
        topUpPlanTranslations: true,
      },
    });

    const t =
      plan.topUpPlanTranslations.find((x) => x.language === "en") ||
      plan.topUpPlanTranslations[0];

    return responseHandler.success(
      res,
      {
        ...plan,
        name: t?.name ?? null,
        description: t?.description ?? null,
      },
      successCodes.TOPUP_PLAN_CREATED,
    );
  } catch (error) {
    console.log("Create Topup Error:", error);
    return handleZodErrors(res, error);
  }
};

const updatetopupPlan = async (req, res) => {
  try {
    const id = BigInt(req.params.id);
    const validatedData = plansValidations.updateTopupPlanSchema.parse(
      req.body,
    );

    const exists = await prisma.topUpPlans.findUnique({ where: { id } });
    if (!exists) {
      return responseHandler.error(res, errorCodes.TOPUP_PLAN_NOT_FOUND);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const { translations, ...baseData } = validatedData;

      await tx.topUpPlans.update({
        where: { id },
        data: baseData,
      });

      if (translations) {
        for (const t of translations) {
          await tx.topUpPlanTranslation.upsert({
            where: {
              topUpPlanId_language: {
                topUpPlanId: id,
                language: t.languageCode,
              },
            },
            update: {
              name: t.name,
              description: t.description,
            },
            create: {
              topUpPlanId: id,
              language: t.languageCode,
              name: t.name,
              description: t.description,
            },
          });
        }
      }

      return tx.topUpPlans.findUnique({
        where: { id },
        include: { topUpPlanTranslations: true },
      });
    });

    const t =
      updated.topUpPlanTranslations.find((x) => x.language === "en") ||
      updated.topUpPlanTranslations[0];

    return responseHandler.success(
      res,
      {
        ...updated,
        name: t?.name ?? null,
        description: t?.description ?? null,
      },
      successCodes.TOPUP_PLAN_UPDATED,
    );
  } catch (error) {
    console.log("Update Topup Error:", error);
    return handleZodErrors(res, error);
  }
};

const deletetopupPlan = async (req, res) => {
  try {
    const id = BigInt(req.params.id);

    const existingPlan = await prisma.topUpPlans.findUnique({ where: { id } });
    if (!existingPlan) {
      return responseHandler.error(res, errorCodes.TOPUP_PLAN_NOT_FOUND);
    }

    const userSubscribed = await prisma.userTopUp.count({
      where: { planId: id },
    });

    if (userSubscribed > 0) {
      return responseHandler.error(res, errorCodes.TOPUP_PLAN_IN_USE);
    }

    await prisma.topUpPlans.delete({ where: { id } });

    return responseHandler.success(res, null, successCodes.TOPUP_PLAN_DELETED);
  } catch (error) {
    console.log("Delete Topup Error:", error);
    return handleZodErrors(res, error);
  }
};

const getAlltopupPlan = async (req, res) => {
  try {
    const lang = res.locals.lang || "en";
    const {
      page = 1,
      limit = 10,
      search,
      isActive,
      isPublic,
      type,
    } = req.query;

    const where = {
      ...(isActive !== undefined && { isActive: isActive === "true" }),
      ...(isPublic !== undefined && { isPublic: isPublic === "true" }),
      ...(type && { type }),
    };

    const [plans, total] = await prisma.$transaction([
      prisma.topUpPlans.findMany({
        where,
        skip: (page - 1) * limit,
        take: Number(limit),
        orderBy: { id: "desc" },
        include: { topUpPlanTranslations: true },
      }),
      prisma.topUpPlans.count({ where }),
    ]);

    const filtered = search
      ? plans.filter((p) => {
          const t =
            p.topUpPlanTranslations.find((x) => x.language === lang) ||
            p.topUpPlanTranslations[0];
          return t?.name?.toLowerCase().includes(search.toLowerCase());
        })
      : plans;

    const formatted = filtered.map((p) => {
      const t =
        p.topUpPlanTranslations.find((x) => x.language === lang) ||
        p.topUpPlanTranslations.find((x) => x.language === "en") ||
        p.topUpPlanTranslations[0];

      return {
        ...p,
        name: t?.name ?? null,
        description: t?.description ?? null,
      };
    });

    return responseHandler.success(
      res,
      {
        plans: formatted,
        total,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(total / limit),
      },
      successCodes.TOPUP_PLAN_FETCHED,
    );
  } catch (error) {
    console.log("Get All Topup Error:", error);
    return handleZodErrors(res, error);
  }
};

const gettopupPlan = async (req, res) => {
  try {
    const lang = res.locals.lang || "en";

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const { type } = req.query;

    const where = {
      isActive: true,
      isPublic: true,
      ...(type ? { type } : {}),
    };

    const [plans, total] = await prisma.$transaction([
      prisma.topUpPlans.findMany({
        where,
        skip,
        take: limit,
        orderBy: { id: "desc" },
        include: { topUpPlanTranslations: true },
      }),
      prisma.topUpPlans.count({ where }),
    ]);

    const formatted = plans.map((p) => {
      const t =
        p.topUpPlanTranslations.find((x) => x.language === lang) ||
        p.topUpPlanTranslations.find((x) => x.language === "en") ||
        p.topUpPlanTranslations[0];

      return {
        ...p,
        name: t?.name ?? null,
        description: t?.description ?? null,
      };
    });

    return responseHandler.success(
      res,
      {
        plans: formatted,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
      successCodes.TOPUP_PLAN_FETCHED,
    );
  } catch (error) {
    console.log("Get Public Topup Error:", error);
    return handleZodErrors(res, error);
  }
};

const gettopupPlanByID = async (req, res) => {
  try {
    const id = BigInt(req.params.id);
    const lang = res.locals.lang || "en";

    const plan = await prisma.topUpPlans.findUnique({
      where: { id },
      include: { topUpPlanTranslations: true },
    });

    if (!plan) {
      return responseHandler.error(res, errorCodes.TOPUP_PLAN_NOT_FOUND);
    }

    const t =
      plan.topUpPlanTranslations.find((x) => x.language === lang) ||
      plan.topUpPlanTranslations.find((x) => x.language === "en") ||
      plan.topUpPlanTranslations[0];

    return responseHandler.success(
      res,
      {
        ...plan,
        name: t?.name ?? null,
        description: t?.description ?? null,
      },
      successCodes.TOPUP_PLAN_FETCHED,
    );
  } catch (error) {
    console.log("Get Topup by ID Error:", error);
    return handleZodErrors(res, error);
  }
};

// Purchase

/**
 * Purchase Subscription or Top-Up
 * Body: {
 *   planId: number,
 *   plan: "subscription" | "topup",
 *   paymentMethod: "wallet" | "card"
 * }
 */

const purchase = async (req, res) => {
  try {
    const { planId, plan, paymentMethod } = req.body;
    const { id: userId } = req.user;
    const lang = res.locals.lang || "en";

    if (!plan && !planId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    if (
      !paymentMethod &&
      !["wallet", "card"].includes(paymentMethod.toLowerCase())
    ) {
      return responseHandler.error(res, errorCodes.INVALID_PAYMENT_METHOD);
    }

    return prisma.$transaction(async (tx) => {
      const userSub = await tx.userSubscription.findFirst({
        where: {
          planStatus: "active",
          isActive: true,
        },
      });

      if (!userSub && plan == "topup") {
        return responseHandler.error(
          res,
          errorCodes.PLAN_WITHOUT_SUBSCRIPTION_NOT_ALLOWED,
        );
      }

      let purchase;

      if (plan == "subscription") {
        const subscriptionPlan = await tx.subscriptionPlans.findUnique({
          where: { id: BigInt(planId) },
        });

        if (!subscriptionPlan) {
          return responseHandler.error(
            res,
            errorCodes.SUBSCRIPTION_PLAN_NOT_FOUND,
          );
        }

        let endDate;
        if (subscriptionPlan.durationType === "months") {
          endDate = dayjs()
            .add(subscriptionPlan.duration, "month")
            .subtract(1, "millisecond");
        } else if (subscriptionPlan.durationType === "days") {
          endDate = dayjs()
            .add(subscriptionPlan.duration, "day")
            .subtract(1, "millisecond");
        }

        purchase = await tx.userSubscription.create({
          data: {
            userId,
            planId: subscriptionPlan.id,
            planName: subscriptionPlan.name,
            planPrice: subscriptionPlan.price,
            durationType: subscriptionPlan.durationType,
            duration: subscriptionPlan.duration,
            startDate: dayjs().toISOString(),
            endDate: endDate.toISOString(),
            paymentMethod,
            isActive: false,
            planStatus: "pending",
          },
        });
      } else if (plan == "topup") {
        const topUpPlan = await tx.topUpPlans.findUnique({
          where: { id: BigInt(planId) },
        });

        if (!topUpPlan) {
          return responseHandler.error(res, errorCodes.TOPUP_PLAN_NOT_FOUND);
        }

        let endDate;
        if (topUpPlan.durationType === "months") {
          endDate = dayjs()
            .add(topUpPlan.duration, "month")
            .subtract(1, "millisecond");
        } else if (topUpPlan.durationType === "days") {
          endDate = dayjs()
            .add(topUpPlan.duration, "day")
            .subtract(1, "millisecond");
        }

        purchase = await tx.userTopUp.create({
          data: {
            userId,
            planId: topUpPlan.id,
            planName: topUpPlan.name,
            planPrice: topUpPlan.price,
            planType: topUpPlan.type,
            durationType: topUpPlan.durationType,
            duration: topUpPlan.duration,
            rideCount: topUpPlan.rideCount,
            usedRideCount: 0,
            startDate: dayjs().toISOString(),
            endDate: endDate.toISOString(),
            paymentMethod,
            isActive: false,
            planStatus: "pending",
          },
        });
      }

      return responseHandler.success(
        res,
        { ...purchase },
        successCodes.PLAN_PURCHASED,
      );
    });
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// const getMyLastPlan = async (req, res) => {
//   try {
//     const { id } = req.user;
//     const userId = BigInt(id);

//     // Fetch last subscription
//     const lastSubscription = await prisma.userSubscription.findFirst({
//       where: {
//         userId,
//         planStatus: { in: ["active", "expired"] },
//       },
//       orderBy: { startDate: "desc" },
//       select: {
//         id: true,
//         planId: true,
//         planName: true,
//         planPrice: true,
//         durationType: true,
//         duration: true,
//         planStatus: true,
//         isActive: true,
//         startDate: true,
//         endDate: true,
//       },
//     });

//     // Fetch ALL top-ups
//     const allTopUps = await prisma.userTopUp.findMany({
//       where: {
//         userId,
//         planStatus: { in: ["active", "expired"] },
//       },
//       orderBy: { startDate: "desc" },
//       select: {
//         id: true,
//         planId: true,
//         planName: true,
//         planPrice: true,
//         planType: true,
//         durationType: true,
//         duration: true,
//         rideCount: true,
//         usedRideCount: true,
//         planStatus: true,
//         isActive: true,
//         startDate: true,
//         endDate: true,
//       },
//     });

//     // Convert ALL top-ups into usable array
//     const topUpsWithUsage = allTopUps.map(t => ({
//       ...t,
//       remainingRides: t.rideCount - t.usedRideCount,
//       remainingDays: (() => {
//         const today = dayjs().startOf("day");
//         const endDate = dayjs(t.endDate).startOf("day");
//         return endDate.diff(today, "day") - 1;
//       })()
//     }));

//     // Subscription with remaining calculation
//     const subscriptionWithRemaining = lastSubscription
//       ? {
//           ...lastSubscription,
//           remainingDays: (() => {
//             const today = dayjs().startOf("day");
//             const endDate = dayjs(lastSubscription.endDate).startOf("day");
//             return endDate.diff(today, "day") - 1;
//           })(),
//         }
//       : null;

//     // Expiry updates
//     const txOps = [];

//     // subscription expire check
//     if (
//       subscriptionWithRemaining &&
//       subscriptionWithRemaining.remainingDays < 0 &&
//       subscriptionWithRemaining.planStatus !== "expired"
//     ) {
//       txOps.push(
//         prisma.userSubscription.update({
//           where: { id: subscriptionWithRemaining.id },
//           data: { planStatus: "expired", isActive: false },
//         })
//       );
//       subscriptionWithRemaining.planStatus = "expired";
//       subscriptionWithRemaining.isActive = false;
//     }

//     // topups expire check
//     topUpsWithUsage.forEach(t => {
//       if (t.remainingDays < 0 && t.planStatus !== "expired") {
//         txOps.push(
//           prisma.userTopUp.update({
//             where: { id: t.id },
//             data: { planStatus: "expired", isActive: false },
//           })
//         );
//         t.planStatus = "expired";
//         t.isActive = false;
//       }
//     });

//     if (txOps.length > 0) {
//       await prisma.$transaction(txOps);
//     }

//     const wallet = await prisma.wallets.findUnique({
//       where:{
//         userId
//       },
//       select:{
//         balance:true
//       }
//     })

//     const isWalletBalanceLow = wallet.balance < 1 ? true : false;

//     // Final Output → ALWAYS ARRAY
//     return responseHandler.success(
//       res,
//       {
//         subscription: subscriptionWithRemaining || null,
//         topUp: topUpsWithUsage,
//         isWalletBalanceLow,
//         walletBalance:wallet.balance  // ALWAYS ARRAY
//       },
//       successCodes.USER_LAST_PLAN_FETCHED
//     );

//   } catch (error) {
//     console.error("Error fetching last plan:", error);
//     return handleZodErrors(res, error);
//   }
// };

// const getMyLastPlan = async (req, res) => {
//   try {
//     const { id } = req.user;
//     const userId = BigInt(id);

//     const lang = res.locals.lang || "en";

//     /* ===============================
//        1️⃣ LAST SUBSCRIPTION
//     =============================== */

//     const allGiftedRides = await prisma.captainGiftPackage.findMany({
//       where: {
//         captainId: userId,
//         isActive: true,
//       },
//       select: {
//         id: true,
//         name: true,
//         code: true,
//         totalRides: true,
//         remainingRides: true,
//         planType: true,
//         note: true,
//         createdAt: true,
//       },
//       orderBy: { id: "desc" },
//     });

//     const lastSubscription = await prisma.userSubscription.findFirst({
//       where: {
//         userId,
//         planStatus: { in: ["active", "expired"] },
//       },
//       orderBy: { startDate: "desc" },

//       select: {
//         id: true,
//         planId: true,
//         planName: true,
//         planPrice: true,
//         durationType: true,
//         duration: true,
//         planStatus: true,
//         isActive: true,
//         startDate: true,
//         endDate: true,
//       },
//     });

//     /* ===============================
//        2️⃣ FETCH ALL TOP-UPS (RAW)
//     =============================== */
//     // const allTopUpsRaw = await prisma.userTopUp.findMany({
//     //   where: {
//     //     userId,
//     //     planStatus: { in: ["active", "expired"] },
//     //   },
//     //   orderBy: { startDate: "desc" },
//     //   select: {
//     //     id: true,
//     //     planId: true,
//     //     planName: true,
//     //     planPrice: true,
//     //     planType: true,
//     //     durationType: true,
//     //     duration: true,
//     //     rideCount: true,
//     //     usedRideCount: true,
//     //     planStatus: true,
//     //     isActive: true,
//     //     startDate: true,
//     //     endDate: true,
//     //   },
//     // });

//     // ✅ Gift Rides

//     const allTopUpsRaw = await prisma.userTopUp.findMany({
//       where: {
//         userId,
//         planStatus: { in: ["active", "expired"] },
//       },
//       orderBy: { startDate: "desc" },
//       select: {
//         id: true,
//         planId: true,
//         planName: true,
//         planPrice: true,
//         planType: true,
//         durationType: true,
//         duration: true,
//         rideCount: true,
//         usedRideCount: true,
//         planStatus: true,
//         isActive: true,
//         startDate: true,
//         endDate: true,

//         // 👇 fetch actual master plan status
//         topUpPlan: {
//           select: {
//             isActive: true, // this is from topUpPlans table
//             name: true,
//             topUpPlanTranslations: {
//               where: { language: lang },
//               select: {
//                 name: true,
//                 description: true,
//               },
//             },
//           },
//         },
//       },
//     });

//     /* ===============================
//        3️⃣ KEEP ONLY ONE NORMAL + ONE SPECIAL
//     =============================== */

//     let latestNormal = null;
//     let latestSpecial = null;

//     for (const t of allTopUpsRaw) {
//       if (t.planType === "normal" && !latestNormal) {
//         latestNormal = t;
//       }
//       if (t.planType === "special" && !latestSpecial) {
//         latestSpecial = t;
//       }
//       if (latestNormal && latestSpecial) break;
//     }

//     const filteredTopUps = [latestNormal, latestSpecial].filter(Boolean);

//     /* ===============================
//        4️⃣ MAP WITH REMAINING DATA
//     =============================== */
//     // const topUpsWithUsage = filteredTopUps.map((t) => ({
//     //   ...t,
//     //   remainingRides: t.rideCount - t.usedRideCount,
//     //   remainingDays: (() => {
//     //     const today = dayjs().startOf("day");
//     //     const endDate = dayjs(t.endDate).startOf("day");
//     //     return endDate.diff(today, "day") - 1;
//     //   })(),
//     // }));

//     const topUpsWithUsage = filteredTopUps.map((t) => {
//       const remainingRides = t.rideCount - t.usedRideCount;

//       const today = dayjs().startOf("day");
//       const endDate = dayjs(t.endDate).startOf("day");
//       const remainingDays = endDate.diff(today, "day");

//       const translations = t.topUpPlan?.topUpPlanTranslations || [];
//       const translation = translations[0];

//       const { topUpPlan, ...cleanData } = t;

//       return {
//         ...cleanData,
//         planName: translation?.name || t.planName,
//         remainingRides,
//         remainingDays,
//         planMasterIsActive: topUpPlan?.isActive ?? false,

//         // ❌ REMOVE THIS
//         giftedRides: allGiftedRides,
//       };
//     });

//     /* ===============================
//        5️⃣ SUBSCRIPTION REMAINING DAYS
//     =============================== */
//     const subscriptionWithRemaining = lastSubscription
//       ? {
//           ...lastSubscription,
//           remainingDays: (() => {
//             const today = dayjs().startOf("day");
//             const endDate = dayjs(lastSubscription.endDate).startOf("day");
//             return endDate.diff(today, "day") - 1;
//           })(),
//         }
//       : null;

//     /* ===============================
//        6️⃣ EXPIRY UPDATES
//     =============================== */
//     const txOps = [];

//     // subscription expire check
//     if (
//       subscriptionWithRemaining &&
//       subscriptionWithRemaining.remainingDays < 0 &&
//       subscriptionWithRemaining.planStatus !== "expired"
//     ) {
//       txOps.push(
//         prisma.userSubscription.update({
//           where: { id: subscriptionWithRemaining.id },
//           data: { planStatus: "expired", isActive: false },
//         }),
//       );
//       subscriptionWithRemaining.planStatus = "expired";
//       subscriptionWithRemaining.isActive = false;
//     }

//     // topups expire check
//     topUpsWithUsage.forEach((t) => {
//       if (t.remainingDays < 0 && t.planStatus !== "expired") {
//         txOps.push(
//           prisma.userTopUp.update({
//             where: { id: t.id },
//             data: { planStatus: "expired", isActive: false },
//           }),
//         );
//         t.planStatus = "expired";
//         t.isActive = false;
//       }
//     });

//     if (txOps.length > 0) {
//       await prisma.$transaction(txOps);
//     }

//     /* ===============================
//        7️⃣ WALLET
//     =============================== */
//     const wallet = await prisma.wallets.findUnique({
//       where: { userId },
//       select: { balance: true },
//     });

//     const isWalletBalanceLow = wallet.balance < 1;

//     /* ===============================
//        8️⃣ RESPONSE (UNCHANGED)
//     =============================== */
//     // return responseHandler.success(
//     //   res,
//     //   {
//     //     subscription: subscriptionWithRemaining || null,
//     //     topUp: topUpsWithUsage, // ✅ STILL ARRAY
//     //     isWalletBalanceLow,
//     //     walletBalance: wallet.balance,
//     //   },
//     //   successCodes.USER_LAST_PLAN_FETCHED,
//     // );

//     return responseHandler.success(
//       res,
//       {
//         subscription: subscriptionWithRemaining || null,
//         topUp: topUpsWithUsage,
//         giftedRides: allGiftedRides, // ✅ move here (ONLY ONCE)
//         isWalletBalanceLow,
//         walletBalance: wallet.balance,
//       },
//       successCodes.USER_LAST_PLAN_FETCHED,
//     );
//   } catch (error) {
//     console.error("Error fetching last plan:", error);
//     return handleZodErrors(res, error);
//   }
// };

const getMyLastPlan = async (req, res) => {
  try {
    const { id } = req.user;
    const userId = BigInt(id);

    const lang = res.locals.lang || "en";

    /* ===============================
       1️⃣ GIFTED RIDES
    =============================== */
    const allGiftedRides = await prisma.captainGiftPackage.findMany({
      where: {
        captainId: userId,
        // isActive: true,
      },
      select: {
        id: true,
        code: true,
        totalRides: true,
        remainingRides: true,
        planType: true,
        note: true,
        startDate: true,
        expiryDate: true,
        createdAt: true,
      },
      orderBy: { id: "asc" },
    });

    /* ===============================
   1️⃣ CLUB GIFTED RIDES BY DATE
=============================== */

    const giftDateMap = {};

    for (const gift of allGiftedRides) {
      const dateKey = `${gift.planType}_${dayjs(gift.startDate).format("YYYY-MM-DD")}`;

      if (!giftDateMap[dateKey]) {
        giftDateMap[dateKey] = {
          id: gift.id,
          planType: gift.planType,
          note: gift.note,
          totalRides: 0,
          remainingRides: 0,
          createdAt: gift.createdAt,
          startDate: gift.startDate,
          expiryDate: gift.expiryDate,
        };
      }

      // ✅ Sum rides
      giftDateMap[dateKey].totalRides += gift.totalRides;
      giftDateMap[dateKey].remainingRides += gift.remainingRides;

      // ✅ FIX: Update note if current one is not null
      if (gift.note) {
        giftDateMap[dateKey].note = gift.note;
      }
    }
    /* Convert object → array */

    const giftedRidesClubbed = Object.values(giftDateMap).sort(
      (a, b) => dayjs(b.startDate).valueOf() - dayjs(a.startDate).valueOf(),
    );

    /* ===============================
       2️⃣ LAST SUBSCRIPTION
    =============================== */
    const lastSubscription = await prisma.userSubscription.findFirst({
      where: {
        userId,
        planStatus: { in: ["active", "expired"] },
      },
      orderBy: { startDate: "desc" },
      select: {
        id: true,
        planId: true,
        planName: true,
        planPrice: true,
        durationType: true,
        duration: true,
        planStatus: true,
        isActive: true,
        startDate: true,
        endDate: true,
      },
    });

    /* ===============================
       3️⃣ ALL TOP-UPS
    =============================== */
    const allTopUpsRaw = await prisma.userTopUp.findMany({
      where: {
        userId,
        planStatus: { in: ["active", "expired"] },
      },
      orderBy: { startDate: "desc" },
      select: {
        id: true,
        planId: true,
        planName: true,
        planPrice: true,
        planType: true,
        durationType: true,
        duration: true,
        rideCount: true,
        usedRideCount: true,
        planStatus: true,
        isActive: true,
        startDate: true,
        endDate: true,
        topUpPlan: {
          select: {
            isActive: true,
            name: true,
            topUpPlanTranslations: {
              where: { language: lang },
              select: {
                name: true,
                description: true,
              },
            },
          },
        },
      },
    });

    /* ===============================
       4️⃣ KEEP ONLY LATEST NORMAL + SPECIAL
    =============================== */
    let latestNormal = null;
    let latestSpecial = null;

    for (const t of allTopUpsRaw) {
      if (t.planType === "normal" && !latestNormal) {
        latestNormal = t;
      }
      if (t.planType === "special" && !latestSpecial) {
        latestSpecial = t;
      }
      if (latestNormal && latestSpecial) break;
    }

    const filteredTopUps = [latestNormal, latestSpecial].filter(Boolean);

    /* ===============================
       5️⃣ MAP TOP-UPS
    =============================== */
    const topUpsWithUsage = filteredTopUps.map((t) => {
      const remainingRides = t.rideCount - t.usedRideCount;

      const today = dayjs().startOf("day");
      const endDate = dayjs(t.endDate).startOf("day");
      const remainingDays = endDate.diff(today, "day");

      const translations = t.topUpPlan?.topUpPlanTranslations || [];
      const translation = translations[0];

      const { topUpPlan, ...cleanData } = t;

      return {
        ...cleanData,
        planName: translation?.name || t.planName,
        remainingRides,
        remainingDays,
        planMasterIsActive: topUpPlan?.isActive ?? false,
      };
    });

    /* ===============================
       6️⃣ SUBSCRIPTION REMAINING DAYS
    =============================== */
    const subscriptionWithRemaining = lastSubscription
      ? {
          ...lastSubscription,
          remainingDays: (() => {
            const today = dayjs().startOf("day");
            const endDate = dayjs(lastSubscription.endDate).startOf("day");
            return endDate.diff(today, "day") - 1;
          })(),
        }
      : null;

    /* ===============================
       7️⃣ EXPIRY UPDATES
    =============================== */
    const txOps = [];

    if (
      subscriptionWithRemaining &&
      subscriptionWithRemaining.remainingDays < 0 &&
      subscriptionWithRemaining.planStatus !== "expired"
    ) {
      txOps.push(
        prisma.userSubscription.update({
          where: { id: subscriptionWithRemaining.id },
          data: { planStatus: "expired", isActive: false },
        }),
      );
      subscriptionWithRemaining.planStatus = "expired";
      subscriptionWithRemaining.isActive = false;
    }

    topUpsWithUsage.forEach((t) => {
      if (t.remainingDays < 0 && t.planStatus !== "expired") {
        txOps.push(
          prisma.userTopUp.update({
            where: { id: t.id },
            data: { planStatus: "expired", isActive: false },
          }),
        );
        t.planStatus = "expired";
        t.isActive = false;
      }
    });

    if (txOps.length > 0) {
      await prisma.$transaction(txOps);
    }

    /* ===============================
       8️⃣ WALLET
    =============================== */
    const wallet = await prisma.wallets.findUnique({
      where: { userId },
      select: { balance: true },
    });

    const isWalletBalanceLow = wallet.balance < 1;

    /* ===============================
       9️⃣ FINAL RESPONSE
    =============================== */
    return responseHandler.success(
      res,
      {
        subscription: subscriptionWithRemaining || null,
        topUp: topUpsWithUsage,
        giftedRides: giftedRidesClubbed, // ✅ ONLY HERE
        isWalletBalanceLow,
        walletBalance: wallet.balance,
      },
      successCodes.USER_LAST_PLAN_FETCHED,
    );
  } catch (error) {
    console.error("Error fetching last plan:", error);
    return handleZodErrors(res, error);
  }
};

// const purchasePlanWebhook = async (data) => {
//   try {
//     const { driverId, purchaseId, planType, paymentGateway, status, transactionId } = data;

//     if (!["subscription", "topup"].includes(planType)) {
//       throw {
//         code: "INVALID_PLAN_TYPE",
//         message: { en: "Invalid plan type", ar: "نوع الخطة غير صالح" },
//         status: 400,
//       };
//     }

//     const userId = BigInt(driverId);
//     const purchaseIdBigInt = BigInt(purchaseId);
//     const startDate = dayjs();

//     return await prisma.$transaction(async (tx) => {
//       if (planType === "subscription") {

//         const plan = await tx.userSubscription.update({
//           where: { id: purchaseIdBigInt },
//           data: {
//             paymentGateway,
//             txnId: transactionId,
//             startDate: startDate.toDate(),
//             endDate:
//               plan.durationType === "months"
//                 ? startDate.add(plan.duration, "month").subtract(1, "millisecond").toDate()
//                 : startDate.add(plan.duration, "day").subtract(1, "millisecond").toDate(),
//             isActive: status == 'active' ? true : false,
//             planStatus: status,
//           },
//         });
//         return plan;
//       } else {
//         // topup
//         const plan = await tx.userTopUp.update({
//           where: { id: purchaseIdBigInt },
//           data: {
//             paymentGateway,
//             txnId: transactionId,
//             startDate: startDate.toDate(),
//             endDate:
//               plan.durationType === "months"
//                 ? startDate.add(plan.duration, "month").subtract(1, "millisecond").toDate()
//                 : startDate.add(plan.duration, "day").subtract(1, "millisecond").toDate(),
//             isActive: status == 'active' ? true : false,
//             planStatus: status
//           },
//         });
//         return plan;
//       }
//     });
//   } catch (error) {
//     console.error("Webhook error:", error);
//     throw error;
//   }
// };

const purchasePlanWebhook = async (data) => {
  try {
    const {
      driverId,
      purchaseId,
      planType,
      paymentGateway,
      status,
      transactionId,
    } = data;

    if (!["subscription", "topup"].includes(planType)) {
      throw {
        code: "INVALID_PLAN_TYPE",
        message: { en: "Invalid plan type", ar: "نوع الخطة غير صالح" },
        status: 400,
      };
    }

    const userId = BigInt(driverId);
    const purchaseIdBigInt = BigInt(purchaseId);
    const startDate = dayjs();

    return await prisma.$transaction(async (tx) => {
      if (planType === "subscription") {
        // 🔹 Fetch existing plan first
        const existingPlan = await tx.userSubscription.findUnique({
          where: { id: purchaseIdBigInt },
          include: { subscription: true }, // assuming relation exists
        });

        if (!existingPlan || !existingPlan.subscription) {
          throw new Error("Subscription plan not found");
        }

        const { durationType, duration } = existingPlan.subscription;

        const updatedPlan = await tx.userSubscription.update({
          where: { id: purchaseIdBigInt },
          data: {
            paymentGateway,
            txnId: transactionId,
            startDate: startDate.toDate(),
            endDate:
              durationType === "months"
                ? startDate
                    .add(duration, "month")
                    .subtract(1, "millisecond")
                    .toDate()
                : startDate
                    .add(duration, "day")
                    .subtract(1, "millisecond")
                    .toDate(),
            isActive: status === "active",
            planStatus: status,
          },
        });

        return updatedPlan;
      } else {
        // 🔹 Fetch existing topup plan first
        const existingTopup = await tx.userTopUp.findUnique({
          where: { id: purchaseIdBigInt },
          include: { topUpPlan: true },
        });

        if (!existingTopup || !existingTopup.topUpPlan) {
          throw new Error("Top-up plan not found");
        }

        const { durationType, duration } = existingTopup.topUpPlan;

        const updatedTopup = await tx.userTopUp.update({
          where: { id: purchaseIdBigInt },
          data: {
            paymentGateway,
            txnId: transactionId,
            startDate: startDate.toDate(),
            endDate:
              durationType === "months"
                ? startDate
                    .add(duration, "month")
                    .subtract(1, "millisecond")
                    .toDate()
                : startDate
                    .add(duration, "day")
                    .subtract(1, "millisecond")
                    .toDate(),
            isActive: status === "active",
            planStatus: status,
          },
        });

        return updatedTopup;
      }
    });
  } catch (error) {
    console.error("Webhook error:", error);
    throw error;
  }
};

// const getAllSubscriptionPurchases = async (req, res) => {
//   try {
//     const {
//       page = 1,
//       limit = 10,
//       search = "",
//       status, // active | expired | cancelled
//       startDate,
//       endDate,
//       paymentGateway, // optional filter
//     } = req.query;

//     const skip = (Number(page) - 1) * Number(limit);
//     const take = Number(limit);

//     // 🧩 Normalize search text
//     const normalizedSearch = search.trim().replace(/\s+/g, " ");

//     // 🗓️ Date filter with dayjs
//     const dateFilter =
//       startDate && endDate
//         ? {
//           createdAt: {
//             gte: dayjs(startDate).startOf("day").toDate(),
//             lte: dayjs(endDate).endOf("day").toDate(),
//           },
//         }
//         : {};

//     // 🔍 Where conditions
//     const where = {
//       planStatus: { not: "pending" },
//       ...(status && { planStatus: status }),
//       ...(paymentGateway && { paymentGateway }),
//       ...dateFilter,
//       ...(normalizedSearch
//         ? {
//           OR: [
//             {
//               subscription: {
//                 planName: {
//                   contains: normalizedSearch,
//                   mode: "insensitive",
//                 },
//               },
//             },
//             {
//               user: {
//                 firstName: { contains: normalizedSearch, mode: "insensitive" },
//               },
//             },
//             {
//               user: {
//                 lastName: { contains: normalizedSearch, mode: "insensitive" },
//               },
//             },
//             {
//               user: {
//                 auth: {
//                   email: { contains: normalizedSearch, mode: "insensitive" },
//                 },
//               },
//             },
//             {
//               txnId: { contains: normalizedSearch, mode: "insensitive" },
//             },
//             // handle multi-word searches
//             ...normalizedSearch.split(" ").map((part) => ({
//               OR: [
//                 { user: { firstName: { contains: part, mode: "insensitive" } } },
//                 { user: { lastName: { contains: part, mode: "insensitive" } } },
//                 { subscription: { planName: { contains: part, mode: "insensitive" } } },
//                 { user: { auth: { email: { contains: part, mode: "insensitive" } } } },
//                 { txnId: { contains: part, mode: "insensitive" } },
//               ],
//             })),
//           ],
//         }
//         : {}),
//     };

//     // ⚡ Query
//     const [subscriptions, total] = await Promise.all([
//       prisma.userSubscription.findMany({
//         where,
//         skip,
//         take,
//         orderBy: { createdAt: "desc" },
//         select: {
//           id: true,
//           userId: true,
//           planId: true,
//           planStatus: true,
//           paymentMethod: true,
//           paymentGateway: true,
//           txnId: true,
//           isActive: true,
//           startDate: true,
//           endDate: true,
//           createdAt: true,
//           updatedAt: true,
//           user: {
//             select: {
//               id: true,
//               firstName: true,
//               lastName: true,
//               profileImg: true,
//               auth: { select: { email: true } },
//             },
//           },
//           subscription: {
//             select: {
//               name: true,
//               price: true,
//               durationType: true,
//               duration: true,
//             },
//           },
//         },
//       }),
//       prisma.userSubscription.count({ where }),
//     ]);

//     return responseHandler.success(res, {
//       subscriptions,
//       total,
//       page: Number(page),
//       limit: Number(limit),
//       totalPages: Math.ceil(total / take)
//     },successCodes.SUBSCRIPTION_PURCHASES_FETCHED)

//   } catch (error) {
//     return handleZodErrors(res, error);
//   }
// };

const getAllSubscriptionPurchases = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      status, // active | expired | cancelled
      startDate,
      endDate,
      paymentGateway, // optional filter
    } = req.query;

    const skip = (Number(page) - 1) * Number(limit);
    const take = Number(limit);
    const normalizedSearch = search.trim().replace(/\s+/g, " ");
    const parts = normalizedSearch.split(" ").filter(Boolean);

    // 🗓️ Date filter using dayjs
    const dateFilter =
      startDate && endDate
        ? {
            createdAt: {
              gte: dayjs(startDate).startOf("day").toDate(),
              lte: dayjs(endDate).endOf("day").toDate(),
            },
          }
        : {};

    // 🔍 Search + Filters
    const where = {
      planStatus: { not: "pending" },
      ...(status && { planStatus: status }),
      ...(paymentGateway && { paymentGateway }),
      ...dateFilter,
      ...(normalizedSearch && {
        OR: [
          {
            subscription: {
              name: { contains: normalizedSearch, mode: "insensitive" },
            },
          },
          {
            user: {
              firstName: { contains: normalizedSearch, mode: "insensitive" },
            },
          },
          {
            user: {
              lastName: { contains: normalizedSearch, mode: "insensitive" },
            },
          },
          {
            user: {
              auth: {
                email: { contains: normalizedSearch, mode: "insensitive" },
              },
            },
          },
          { txnId: { contains: normalizedSearch, mode: "insensitive" } },
          ...parts.flatMap((part) => [
            { subscription: { name: { contains: part, mode: "insensitive" } } },
            { user: { firstName: { contains: part, mode: "insensitive" } } },
            { user: { lastName: { contains: part, mode: "insensitive" } } },
            {
              user: {
                auth: { email: { contains: part, mode: "insensitive" } },
              },
            },
            { txnId: { contains: part, mode: "insensitive" } },
          ]),
        ],
      }),
    };

    const [subscriptions, total] = await Promise.all([
      prisma.userSubscription.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          userId: true,
          planId: true,
          planStatus: true,
          paymentMethod: true,
          paymentGateway: true,
          txnId: true,
          isActive: true,
          startDate: true,
          endDate: true,
          createdAt: true,
          updatedAt: true,
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              profileImg: true,
              auth: { select: { email: true } },
            },
          },
          subscription: {
            select: {
              name: true,
              price: true,
              durationType: true,
              duration: true,
            },
          },
        },
      }),
      prisma.userSubscription.count({ where }),
    ]);

    return responseHandler.success(
      res,
      {
        subscriptions,
        total,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(total / take),
      },
      successCodes.SUBSCRIPTION_PURCHASES_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// const getAllTopUpPurchases = async (req, res) => {
//   try {
//     const {
//       page = 1,
//       limit = 10,
//       search = "",
//       status, // active | expired | cancelled
//       startDate,
//       endDate,
//       paymentGateway, // optional filter
//     } = req.query;

//     const skip = (Number(page) - 1) * Number(limit);
//     const take = Number(limit);

//     // 🧩 Normalize search text
//     const normalizedSearch = search.trim().replace(/\s+/g, " ");

//     // 🗓️ Date filter with dayjs
//     const dateFilter =
//       startDate && endDate
//         ? {
//           createdAt: {
//             gte: dayjs(startDate).startOf("day").toDate(),
//             lte: dayjs(endDate).endOf("day").toDate(),
//           },
//         }
//         : {};

//     // 🔍 Where conditions
//     const where = {
//       planStatus: { not: "pending" },
//       ...(status && { planStatus: status }),
//       ...(paymentGateway && { paymentGateway }),
//       ...dateFilter,
//       ...(normalizedSearch
//         ? {
//           OR: [
//             {
//               subscription: {
//                 planName: {
//                   contains: normalizedSearch,
//                   mode: "insensitive",
//                 },
//               },
//             },
//             {
//               user: {
//                 firstName: { contains: normalizedSearch, mode: "insensitive" },
//               },
//             },
//             {
//               user: {
//                 lastName: { contains: normalizedSearch, mode: "insensitive" },
//               },
//             },
//             {
//               user: {
//                 auth: {
//                   email: { contains: normalizedSearch, mode: "insensitive" },
//                 },
//               },
//             },
//             {
//               txnId: { contains: normalizedSearch, mode: "insensitive" },
//             },
//             // handle multi-word searches
//             ...normalizedSearch.split(" ").map((part) => ({
//               OR: [
//                 { user: { firstName: { contains: part, mode: "insensitive" } } },
//                 { user: { lastName: { contains: part, mode: "insensitive" } } },
//                 { subscription: { planName: { contains: part, mode: "insensitive" } } },
//                 { user: { auth: { email: { contains: part, mode: "insensitive" } } } },
//                 { txnId: { contains: part, mode: "insensitive" } },
//               ],
//             })),
//           ],
//         }
//         : {}),
//     };

//     // ⚡ Query
//     const [topups, total] = await Promise.all([
//       prisma.userTopUp.findMany({
//         where,
//         skip,
//         take,
//         orderBy: { createdAt: "desc" },
//         select: {
//           id: true,
//           userId: true,
//           planId: true,
//           planStatus: true,
//           paymentMethod: true,
//           paymentGateway: true,
//           txnId: true,
//           isActive: true,
//           startDate: true,
//           endDate: true,
//           createdAt: true,
//           updatedAt: true,
//           rideCount:true,
//           usedRideCount:true,
//           user: {
//             select: {
//               id: true,
//               firstName: true,
//               lastName: true,
//               profileImg: true,
//               auth: { select: { email: true } },
//             },
//           },
//           topUpPlan: {
//             select: {
//               name: true,
//               price: true,
//               durationType: true,
//               duration: true,
//             },
//           },
//         },
//       }),
//       prisma.userTopUp.count({ where }),
//     ]);

//     return responseHandler.success(res, {
//       topups,
//       total,
//       page: Number(page),
//       limit: Number(limit),
//       totalPages: Math.ceil(total / take)
//     },successCodes.TOPUP_PURCHASES_FETCHED)

//   } catch (error) {
//     return handleZodErrors(res, error);
//   }
// };

const getAllTopUpPurchases = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      status, // active | expired | used
      startDate,
      endDate,
      paymentGateway, // optional filter
    } = req.query;

    const skip = (Number(page) - 1) * Number(limit);
    const take = Number(limit);
    const normalizedSearch = search.trim().replace(/\s+/g, " ");
    const parts = normalizedSearch.split(" ").filter(Boolean);

    // 🗓️ Date filter using dayjs
    const dateFilter =
      startDate && endDate
        ? {
            createdAt: {
              gte: dayjs(startDate).startOf("day").toDate(),
              lte: dayjs(endDate).endOf("day").toDate(),
            },
          }
        : {};

    // 🔍 Search + Filters
    const where = {
      planStatus: { not: "pending" },
      ...(status && { planStatus: status }),
      ...(paymentGateway && { paymentGateway }),
      ...dateFilter,
      ...(normalizedSearch && {
        OR: [
          {
            topUpPlan: {
              name: { contains: normalizedSearch, mode: "insensitive" },
            },
          },
          {
            user: {
              firstName: { contains: normalizedSearch, mode: "insensitive" },
            },
          },
          {
            user: {
              lastName: { contains: normalizedSearch, mode: "insensitive" },
            },
          },
          {
            user: {
              auth: {
                email: { contains: normalizedSearch, mode: "insensitive" },
              },
            },
          },
          { txnId: { contains: normalizedSearch, mode: "insensitive" } },
          ...parts.flatMap((part) => [
            { topUpPlan: { name: { contains: part, mode: "insensitive" } } },
            { user: { firstName: { contains: part, mode: "insensitive" } } },
            { user: { lastName: { contains: part, mode: "insensitive" } } },
            {
              user: {
                auth: { email: { contains: part, mode: "insensitive" } },
              },
            },
            { txnId: { contains: part, mode: "insensitive" } },
          ]),
        ],
      }),
    };

    const [topups, total] = await Promise.all([
      prisma.userTopUp.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          userId: true,
          planId: true,
          planType: true,
          planStatus: true,
          paymentMethod: true,
          paymentGateway: true,
          txnId: true,
          isActive: true,
          startDate: true,
          endDate: true,
          createdAt: true,
          updatedAt: true,
          rideCount: true,
          usedRideCount: true,
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              profileImg: true,
              auth: { select: { email: true } },
            },
          },
          topUpPlan: {
            select: {
              name: true,
              price: true,
              durationType: true,
              duration: true,
              type: true,
            },
          },
        },
      }),
      prisma.userTopUp.count({ where }),
    ]);

    return responseHandler.success(
      res,
      {
        topups,
        total,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(total / take),
      },
      successCodes.TOPUP_PURCHASES_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getDailyPurchasesAnalytics = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    const end = endDate ? dayjs(endDate) : dayjs();
    const start = startDate ? dayjs(startDate) : end.subtract(30, "day");

    if (!start.isValid() || !end.isValid()) {
      return res.status(400).json({ message: "Invalid date format" });
    }

    // Fetch all metrics from materialized view
    const data = await prisma.dailyPurchasesAnalytics.findMany({
      where: {
        date: {
          gte: start.startOf("day").toDate(),
          lte: end.endOf("day").toDate(),
        },
      },
      orderBy: {
        date: "asc",
      },
    });

    // Transform to ensure numbers are JS numbers (optional)
    const chartData = data.map((d) => ({
      date: dayjs(d.date).format("YYYY-MM-DD"),
      total_subscription_purchases: Number(d.total_subscription_purchases ?? 0),
      total_subscription_amount: Number(d.total_subscription_amount ?? 0),
      total_topup_purchases: Number(d.total_topup_purchases ?? 0),
      total_topup_amount: Number(d.total_topup_amount ?? 0),
    }));

    return responseHandler.success(
      res,
      chartData,
      successCodes.DAILY_PURCHASES_ANALYTICS_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

const getAnalytics = async (req, res) => {
  try {
    // 1️⃣ Fetch all materialized views
    const dailyPurchases = await prisma.dailyPurchasesAnalytics.findMany({
      orderBy: { date: "asc" },
    });

    const planWeightage = await prisma.planSalesWeightage.findMany({
      orderBy: { total_revenue: "desc" },
    });

    const kpiSummary = await prisma.subscriptionTopupKpiSummary.findFirst();

    const paymentGatewayAnalytics =
      await prisma.paymentGatewayAnalytics.findMany({
        orderBy: [
          { total_subscription_revenue: "desc" },
          { total_topup_revenue: "desc" },
        ],
      });

    return responseHandler.success(
      res,
      {
        dailyPurchases,
        planWeightage,
        kpiSummary,
        paymentGatewayAnalytics,
      },
      successCodes.KPI_SUMMARY_FETCHED,
    );
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// const getEarnings = async (req, res) => {
//   try {
//     const { period } = req.query; // "today", "week", "month"

//     const now = new Date();
//     let startDate, endDate;

//     if (period === "week") {
//       const day = now.getDay(); // 0-Sun, 1-Mon
//       startDate = new Date(now);
//       startDate.setDate(now.getDate() - day); // start of week (Sun)
//       startDate.setHours(0, 0, 0, 0);
//       endDate = new Date(now);
//       endDate.setHours(23, 59, 59, 999);
//     } else if (period === "month") {
//       startDate = new Date(now.getFullYear(), now.getMonth(), 1);
//       endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
//     } else {
//       // default today
//       startDate = new Date(now.setHours(0, 0, 0, 0));
//       endDate = new Date(now.setHours(23, 59, 59, 999));
//     }

//     // 1️⃣ Subscription earnings
//     const subscriptionEarnings = await prisma.userSubscription.aggregate({
//       _sum: { planPrice: true },
//       where: {
//         createdAt: { gte: startDate, lte: endDate },
//         planStatus: {
//           in:["active","expired"]
//         },
//       },
//     });

//     // 2️⃣ Topup earnings
//     const topupEarnings = await prisma.userTopUp.aggregate({
//       _sum: { planPrice: true },
//       where: {
//         createdAt: { gte: startDate, lte: endDate },
//         planStatus: {
//           in:["active","expired"]
//         },
//       },
//     });

//     // 3️⃣ Platform commission (only from rides not using topup commission)
//     const platformCommission = await prisma.ridePayments.aggregate({
//       _sum: { platformEarnings: true },
//       where: {
//         createdAt: { gte: startDate, lte: endDate },
//         commisionFromTopup: false,
//       },
//     });

//     return responseHandler.success(res,{
//       period,
//       subscriptionEarnings: subscriptionEarnings._sum.planPrice || 0,
//       topupEarnings: topupEarnings._sum.planPrice || 0,
//       platformCommission: platformCommission._sum.platformEarnings || 0,
//     },successCodes.KPI_SUMMARY_FETCHED)

//   } catch (err) {
//      return handleZodErrors(res,err)
//   }
// };

const getEarnings = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    // 🕒 Default: past 7 days till today
    const start = startDate
      ? dayjs(startDate).startOf("day")
      : dayjs().subtract(7, "day").startOf("day");
    const end = endDate ? dayjs(endDate).endOf("day") : dayjs().endOf("day");

    const startRange = start.toDate();
    const endRange = end.toDate();

    // 1️⃣ Subscription earnings
    const subscriptionEarnings = await prisma.userSubscription.aggregate({
      _sum: { planPrice: true },
      where: {
        createdAt: { gte: startRange, lte: endRange },
        planStatus: { in: ["active", "expired"] },
      },
    });

    // 2️⃣ Topup earnings
    const topupEarnings = await prisma.userTopUp.aggregate({
      _sum: { planPrice: true },
      where: {
        createdAt: { gte: startRange, lte: endRange },
        planStatus: { in: ["active", "expired"] },
      },
    });

    console.log("startRange", startRange, "endRange", endRange);

    // 3️⃣ Platform commission (only from rides not using topup commission)
    const platformCommission = await prisma.ridePayments.aggregate({
      _sum: { platformCommission: true },
      where: {
        createdAt: { gte: startRange, lte: endRange },
        commisionFromTopup: false,
      },
    });

    console.log("platformCommission", platformCommission);

    return responseHandler.success(
      res,
      {
        range: {
          start: start.format("YYYY-MM-DD"),
          end: end.format("YYYY-MM-DD"),
        },
        subscriptionEarnings: Number(subscriptionEarnings._sum.planPrice) || 0,
        topupEarnings: Number(topupEarnings._sum.planPrice) || 0,
        platformCommission:
          Number(platformCommission._sum.platformCommission) || 0,
      },
      successCodes.KPI_SUMMARY_FETCHED,
    );
  } catch (err) {
    console.error("🚨 Error fetching earnings:", err);
    return handleZodErrors(res, err);
  }
};

async function refreshAllMaterializedViews() {
  try {
    const views = [
      "daily_purchases_analytics_mat",
      "plan_sales_weightage_mat",
      "subscription_topup_kpi_summary_mat",
      "payment_gateway_analytics_mat",
    ];

    for (const view of views) {
      console.log(`Refreshing view: ${view}`);
      await prisma.$executeRawUnsafe(`REFRESH MATERIALIZED VIEW "${view}"`);
    }

    console.log("All materialized views refreshed successfully.");
  } catch (error) {
    console.error("Failed to refresh materialized views:", error);
  } finally {
    await prisma.$disconnect();
  }
}

const getAllSubscriptionOfDriver = async (req, res) => {
  try {
    const driverId = BigInt(req.params.driverId);
    const { page = 1, limit = 10, status, isActive } = req.query;

    const skip = (Number(page) - 1) * Number(limit);

    const where = { userId: driverId };

    // Plan status filter
    if (status) {
      where.planStatus = status;
    } else {
      where.planStatus = {
        in: ["active", "expired"],
      };
    }

    // isActive filter
    if (typeof isActive !== "undefined") {
      where.isActive = String(isActive) === "true";
    }

    const [total, subscriptions] = await Promise.all([
      prisma.userSubscription.count({ where }),
      prisma.userSubscription.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: Number(limit),
        select: {
          id: true,
          userId: true,
          planId: true,
          planStatus: true,
          paymentMethod: true,
          paymentGateway: true,
          txnId: true,
          isActive: true,
          startDate: true,
          endDate: true,
          createdAt: true,
          updatedAt: true,
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              profileImg: true,
              auth: { select: { email: true } },
            },
          },
          subscription: {
            select: {
              name: true,
              price: true,
              durationType: true,
              duration: true,
            },
          },
        },
      }),
    ]);

    return responseHandler.success(
      res,
      {
        total,
        page: Number(page),
        limit: Number(limit),
        subscriptions,
      },
      successCodes.SUBSCRIPTION_PURCHASES_FETCHED,
    );
  } catch (error) {
    console.error(error);
    return handleZodErrors(res, error);
  }
};

// const getAllSubscriptionOfDriver = async (req, res) => {
//   try {
//     const driverId = BigInt(req.params.driverId);
//     const { page = 1, limit = 10, status, isActive } = req.query;

//     const skip = (page - 1) * limit;
//     const where = { userId: driverId };

//     if (status) where.planStatus = status;
//     if (isActive !== undefined) where.isActive = isActive === "true";

//     const [total, subscriptions] = await Promise.all([
//       prisma.userSubscription.count({ where }),
//       prisma.userSubscription.findMany({
//         where,
//         orderBy: { createdAt: "desc" },
//         skip: Number(skip),
//         take: Number(limit),
//         select: {
//           id: true,
//           userId: true,
//           planId: true,
//           planStatus: true,
//           paymentMethod: true,
//           paymentGateway: true,
//           txnId: true,
//           isActive: true,
//           startDate: true,
//           endDate: true,
//           createdAt: true,
//           updatedAt: true,
//           user: {
//             select: {
//               id: true,
//               firstName: true,
//               lastName: true,
//               profileImg: true,
//               auth: { select: { email: true } },
//             },
//           },
//           subscription: {
//             select: {
//               name: true,
//               price: true,
//               durationType: true,
//               duration: true,
//             },
//           },
//         },
//       }),
//     ]);

//     return responseHandler.success(
//       res,
//       {
//         total,
//         page: Number(page),
//         limit: Number(limit),
//         subscriptions,
//       },
//       successCodes.SUBSCRIPTION_PURCHASES_FETCHED,
//     );
//   } catch (error) {
//     console.error(error);
//     return handleZodErrors(res, error);
//   }
// };

const getAllTopUpOfDriver = async (req, res) => {
  try {
    const driverId = BigInt(req.params.driverId);
    const { page = 1, limit = 10, status, isActive } = req.query;

    const skip = (page - 1) * limit;
    const where = { userId: driverId };

    if (status) where.planStatus = status;
    if (isActive !== undefined) where.isActive = isActive === "true";

    const [total, topUps] = await Promise.all([
      prisma.userTopUp.count({ where }),
      prisma.userTopUp.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: Number(skip),
        take: Number(limit),
        select: {
          id: true,
          userId: true,
          planId: true,
          planStatus: true,
          planType: true,
          paymentMethod: true,
          paymentGateway: true,
          txnId: true,
          isActive: true,
          startDate: true,
          endDate: true,
          createdAt: true,
          updatedAt: true,
          rideCount: true,
          usedRideCount: true,
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              profileImg: true,
              auth: { select: { email: true } },
            },
          },
          topUpPlan: {
            select: {
              name: true,
              price: true,
              durationType: true,
              duration: true,
              type: true,
            },
          },
        },
      }),
    ]);

    return responseHandler.success(
      res,
      {
        topUps,
        total,
        page: Number(page),
        limit: Number(limit),
      },
      successCodes.TOPUP_PURCHASES_FETCHED,
    );
  } catch (error) {
    console.error(error);
    return handleZodErrors(res, error);
  }
};

export default {
  createSubscriptionPlan,
  updateSubscriptionPlan,
  deleteSubscriptionPlan,
  getAllSubscriptionPlan,
  getSubscriptionPlanByID,
  getSubscriptionPlan,
  createtopupPlan,
  updatetopupPlan,
  deletetopupPlan,
  getAlltopupPlan,
  gettopupPlan,
  gettopupPlanByID,
  purchase,
  getMyLastPlan,
  purchasePlanWebhook,
  getAllSubscriptionPurchases,
  getAllTopUpPurchases,
  getDailyPurchasesAnalytics,
  getAnalytics,
  refreshAllMaterializedViews,
  getEarnings,
  getAllSubscriptionOfDriver,
  getAllTopUpOfDriver,
};
