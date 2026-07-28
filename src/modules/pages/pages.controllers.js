import errorCodes from "#utils/errorCodes.js";
import handleZodErrors from "#utils/errorHandler.js";
import responseHandler from "#utils/responseHandler.js";
import successCodes from "#utils/successCodes.js";
import prisma from "../../database/db.js";
import { createStaticPageSchema, updateStaticPageSchema } from "./pages.validation.js";

const slugify = (text) => {
  return text
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
};

// Create Page
const createPage = async (req, res) => {
  try {
    const validatedData = createStaticPageSchema.parse(req.body);
    const slug = slugify(validatedData.slug || validatedData.title);

    const page = await prisma.staticPage.create({
      data: {
        title: validatedData.title,
        slug,
        content: validatedData.content,
      },
    });

    return responseHandler.success(res, page, successCodes.PAGE_CREATED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Update Page
const updatePage = async (req, res) => {
  try {
    const { id } = req.params;
    const validatedData = updateStaticPageSchema.parse(req.body);

    // Generate slug if provided, or skip it
    if (validatedData.slug) {
      validatedData.slug = slugify(validatedData.slug);
    }

    const page = await prisma.staticPage.update({
      where: { id: BigInt(id) },
      data: validatedData,
    });

    return responseHandler.success(res, page, successCodes.PAGE_UPDATED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Delete Page
const deletePage = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.staticPage.delete({ where: { id: BigInt(id) } });
    return responseHandler.success(res, null, successCodes.PAGE_DELETED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Get all Pages (no content)
// const getAllPages = async (req, res) => {
//   try {
//     const pages = await prisma.staticPage.findMany({
//       select: {
//         id: true,
//         title: true,
//         slug: true,
//         createdAt: true,
//         updatedAt: true,
//       },
//     });

//     return responseHandler.success(res, pages, successCodes.PAGES_FETCHED);
//   } catch (error) {
//     return handleZodErrors(res, error);
//   }
// };

const getAllPages = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const [pages, totalCount] = await Promise.all([
      prisma.staticPage.findMany({
        skip,
        take: limit,
        select: {
          id: true,
          title: true,
          slug: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.staticPage.count()
    ]);

    return responseHandler.success(res, {
      pages,
      total:totalCount,
      totalPages: Math.ceil(totalCount / limit),
      page: Number(page),
      limit: Number(limit)
    }, successCodes.PAGES_FETCHED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Render page by slug
const getPageBySlug = async (req, res) => {
  try {
    const { slug } = req.params;

    const page = await prisma.staticPage.findUnique({ where: { slug } });

    if (!page) {
      return res.status(errorCodes.PAGE_NOT_FOUND.status).render("404", {
        code: errorCodes.PAGE_NOT_FOUND.code,
        message: errorCodes.PAGE_NOT_FOUND.message,
      });
    }

    res.render("static-page", {
      title: page.title,
      content: page.content,
    });
  } catch (error) {
    res.status(errorCodes.SERVER_ERROR.status).render("error", {
      code: errorCodes.SERVER_ERROR.code,
      message: errorCodes.SERVER_ERROR.message,
    });
  }
};

const getPageByID = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if id is a valid BigInt or numeric string
    if (!/^\d+$/.test(id)) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT);
    }

    const page = await prisma.staticPage.findUnique({
      where: { id: BigInt(id) }
    });

    if (!page) {
      return responseHandler.error(res, errorCodes.PAGE_NOT_FOUND);
    }

    return responseHandler.success(res, page, successCodes.PAGES_FETCHED);
  } catch (error) {
    handleZodErrors(res, error);
  }
};


export default {
  createPage,
  updatePage,
  getPageByID,
  deletePage,
  getAllPages,
  getPageBySlug,
};
