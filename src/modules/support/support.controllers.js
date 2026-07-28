import { createTicketSchema, createMessageSchema } from './support.validations.js';
import errorCodes from '#utils/errorCodes.js';
import successCodes from '#utils/successCodes.js';
import responseHandler from '#utils/responseHandler.js';
import prisma from "../../database/db.js";
import { dayjs } from "#utils/dayjs.js";
import handleZodErrors from '#utils/errorHandler.js';
import { generatePresignedDownloadUrl, generatePresignedUploadUrl } from '#utils/s3.js';
import { sendSupportMessageNotification } from '#utils/firebaseFunction.js';
import { redis } from "../../database/redis.js";
import { notificationQueue } from '../../queues/index.js'

// helper function

const getFcmToken = async (userId) => {
  console.log('Fetching FCM token for user:', userId.toString());
  let token = await redis.get(`fcm:${BigInt(userId)}`);
  if (!token) {
    let result = await prisma.fCMToken.findUnique({
      where: {
        userId
      },
      select: {
        token: true
      }
    })
    console.log('token resut : ', result)
    if (result) {
      await redis.set(`fcm:${BigInt(userId)}`, result.token);
      token = result.token
    }
    else {
      token = null
    }
  }
  return token;
}

// Create a new support ticket
const createTicket = async (req, res) => {
  const { id } = req.user;

  try {
    const validatedData = createTicketSchema.parse({ creatorId: id, ...req.body });

    const result = await prisma.$transaction(async (tx) => {
      // 1. Create the ticket
      const ticket = await tx.supportTickets.create({
        data: {
          creatorId: validatedData.creatorId,
          subject: validatedData.subject,
          description: validatedData.description,
        },
      });

      let message = null;

      // 2. Create a message for the ticket description or attachments
      if (validatedData.description || (validatedData.attachments?.length ?? 0) > 0) {
        message = await tx.supportMessages.create({
          data: {
            ticketId: ticket.id,
            senderId: validatedData.creatorId,
            message: validatedData.description || "User uploaded attachments",
            type:
              validatedData.attachments?.length > 0 ? "media" : "text",
          },
        });

        // 3. Handle attachments if present
        if (validatedData.attachments?.length > 0) {
          const attachmentsData = validatedData.attachments.map((att) => ({
            ticketId: ticket.id,
            messageId: message.id,
            fileKey: att.fileKey,
            fileType: att.fileType,
          }));

          await tx.supportAttachments.createMany({
            data: attachmentsData,
          });
        }
      }

      try {
        const payload = {
          service: "support",
          translations: [
            {
              languageCode: "en",
              title: `Support request - ${validatedData.subject}`
            },
            {
              languageCode: "ar",
              title: `طلب دعم - ${validatedData.subject}` // Arabic translation
            },
          ]
        };

        await notificationQueue.add('notify-admin',payload, {
          jobId: `admin-support-${Date.now()}`
        })
      } catch (notifyErr) {
        console.warn('support notification error', notifyErr.message);
      }

      return ticket;
    });

    return responseHandler.success(res, result, successCodes.TICKET_CREATED);
  } catch (error) {
    return handleZodErrors(res, error);
  }
};

// Get a single support ticket
const getTicket = async (req, res) => {
  try {
    const { id } = req.params;
    const ticket = await prisma.supportTickets.findUnique({
      where: { id }
    });

    if (!ticket) {
      return responseHandler.error(res, errorCodes.TICKET_NOT_FOUND);
    }

    return responseHandler.success(res, ticket, successCodes.TICKET_FETCHED);
  } catch (error) {
    return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
  }
};

// Get all support tickets with some query params
const getTickets = async (req, res) => {

  console.log('response--', req.user);
  try {
    const { id, role } = req.user;
    const {
      all,
      creatorId,
      page = 1,
      limit = 10,
      status,
      from,
      to,
    } = req.query;

    const where = {};



    // Access control
    if (all === 'true' && role === 'admin') {
      // Admin fetching all tickets – no restriction
    } else if (creatorId && role === 'admin') {
      where.creatorId = BigInt(creatorId);
    } else {
      where.creatorId = id;
    }

    // Apply status filter
    if (status) where.status = status;

    // Apply date range filter
    if (from && to) {
      const fromDate = dayjs(from).startOf('day').toDate();
      const toDate = dayjs(to).endOf('day').toDate();

      where.createdAt = {
        gte: fromDate,
        lte: toDate,
      };
    }

    const take = parseInt(limit);
    const skip = (parseInt(page) - 1) * take;

    const totalCount = await prisma.supportTickets.count({ where });

    const tickets = await prisma.supportTickets.findMany({
      where,
      select: {
        id: true,
        subject: true,
        description: true,
        creatorId: true,
        status: true,
        acceptedBy: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            roleName: true
          }
        }
      },
      skip,
      take,
      orderBy: { createdAt: 'desc' }
    });

    console.log('tckets ::::', tickets)

    return responseHandler.success(res, {
      tickets,
      total: totalCount,
      page: parseInt(page),
      limit: take,
      totalPages: Math.ceil(totalCount / take)
    }, successCodes.TICKET_FETCHED);
  } catch (error) {
    console.log('error', error)
    return handleZodErrors(res, error);
  }
};

// Accept ticket by admin
const acceptTicket = async (req, res) => {
  try {
    const { id: ticketId } = req.params;
    const { id } = req.user

    const ticket = await prisma.supportTickets.update({
      where: { id: ticketId },
      data: {
        acceptedBy: id,
        status: "in_progress"
      }
    });

    return responseHandler.success(res, ticket, successCodes.TICKET_ACCEPTED);
  } catch (error) {
    return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
  }
};

// Close ticket by admin
const closeTicket = async (req, res) => {
  const { id: ticketId } = req.params;

  try {
    const updated = await prisma.supportTickets.update({
      where: { id: BigInt(ticketId) },
      data: {
        status: 'closed'
      },
    });

    return responseHandler.success(res, updated, successCodes.TICKET_CLOSED);
  } catch (error) {
    return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
  }
};


// create message
const createMessage = async (req, res) => {
  try {
    const { id: senderId, role } = req.user;

    console.log('Role for support api', role)

    const validatedData = createMessageSchema.parse({
      senderId,
      ...req.body
    });

    const message = await prisma.supportMessages.create({
      data: {
        ticketId: BigInt(validatedData.ticketId),
        senderId: BigInt(senderId),
        message: validatedData.message || "User uploaded attachments",
      },
      select: {
        id: true,
        ticketId: true,
        senderId: true,
        message: true,
        type: true,
        attachments: true,
        createdAt: true,
        updatedAt: true,
        ticket: {
          select: {
            subject: true,
            creatorId: true
          }
        }
      }
    });

    // If attachments exist, save them
    if (validatedData.attachments?.length > 0) {
      const attachmentsData = validatedData.attachments.map(att => ({
        ticketId: BigInt(validatedData.ticketId),
        messageId: message.id,
        fileKey: att.fileKey, // You could extract key from URL if needed
        fileType: att.fileType,
      }));

      await prisma.supportAttachments.createMany({
        data: attachmentsData,
      });
    }

    console.log('role of support : ', role)

    // let fcmToken
    // if(role == 'admin'){
    //   fcmToken = await getFcmToken(message.ticket.creatorId)
    //   await sendSupportMessageNotification(fcmToken,{
    //     ticketId:message.ticketId.toString(),
    //     senderId:message.senderId.toString(),
    //     message:message.message,
    //     subject:message.ticket.subject
    //   })
    // }



    return responseHandler.success(res, message, successCodes.MESSAGE_SENT);
  } catch (error) {
    console.log('create message error : ', error)
    return responseHandler.error(res, error);
  }
};

// get all messages of ticket
const getTicketMessages = async (req, res) => {
  try {
    const { id: ticketId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    if (!ticketId) {
      return responseHandler.error(res, errorCodes.VALIDATION_ERROR, "Ticket ID is required.");
    }

    const ticketExists = await prisma.supportTickets.findUnique({
      where: { id: BigInt(ticketId) },
    });

    console.log(`Ticket :`, ticketExists)

    if (!ticketExists) {
      return responseHandler.error(res, errorCodes.TICKET_NOT_FOUND, "Ticket not found.");
    }

    const [messages, total] = await Promise.all([
      prisma.supportMessages.findMany({
        where: {
          ticketId: ticketExists.id,
        },
        orderBy: {
          createdAt: 'asc',
        },
        skip,
        take: limit,
        include: {
          sender: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
            },
          },
          attachments: {
            select: {
              fileKey: true,
              fileType: true,
            },
          },
        },
      }),
      prisma.supportMessages.count({
        where: {
          ticketId: BigInt(ticketId),
        },
      }),
    ]);

    console.log('messages : ', messages)

    return responseHandler.success(res, {
      messages,
      total,
      totalPages: Math.ceil(total / limit),
      page: Number(page),
      limit: Number(limit)
    }, successCodes.MESSAGES_FETCHED);
  } catch (error) {
    return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
  }
};

// S3

const getUploadUrl = async (req, res) => {
  try {
    const { id: userId } = req.user
    const { originalFileName, ticketId } = req.body;
    if (!originalFileName || !ticketId) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT, "Filename and ticketId required.");
    }

    const { uploadUrl, fileKey } = await generatePresignedUploadUrl('support', ticketId, originalFileName);
    return responseHandler.success(res, { uploadUrl, fileKey }, successCodes.PRESIGNED_URL_GENERATED.message);
  } catch (error) {
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

const getDownloadUrl = async (req, res) => {
  try {
    const { fileKey } = req.query;
    if (!fileKey) {
      return responseHandler.error(res, errorCodes.INVALID_INPUT, "File key is required.");
    }

    const downloadUrl = await generatePresignedDownloadUrl(fileKey);
    return responseHandler.success(res, { downloadUrl }, successCodes.PRESIGNED_URL_GENERATED.message);
  } catch (error) {
    return responseHandler.error(res, errorCodes.INTERNAL_SERVER_ERROR, error.message);
  }
};

export default {
  createTicket,
  getTicket,
  getTickets,
  acceptTicket,
  closeTicket,
  getTicketMessages,
  createMessage,
  getUploadUrl,
  getDownloadUrl
}