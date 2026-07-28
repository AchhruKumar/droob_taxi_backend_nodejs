import { z } from "zod";

// Validation for creating a support ticket

const createTicketSchema = z.object({
    creatorId: z.string(),
    subject: z.string(),
    description: z.string(),
    attachments: z.array(
        z.object({
          fileKey: z.string(),
          fileType: z.string(),
        })
      ).optional(),  // Attachments are optional
  });

// Validation for creating a support message
const createMessageSchema = z.object({
  ticketId: z.string(),
  senderId: z.string(),
  message: z.string(),
  attachments: z.array(
    z.object({
      fileKey: z.string(),
      fileType: z.string(),
    })
  ).optional(),  // Attachments are optional
});

// Validation for adding an attachment
const addAttachmentSchema = z.object({
  ticketId: z.bigint(),
  messageId: z.bigint(),
  fileUrl: z.string(),
  fileType: z.string(),
});

export {
    createMessageSchema,
    createTicketSchema,
    addAttachmentSchema
}