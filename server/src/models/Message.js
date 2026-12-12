import mongoose from 'mongoose';

/**
 * A message: who sent it, in which conversation, the text and/or image, and when.
 * type "system" is used for group events such as "Asha added Ravi" (sender is null).
 */
const messageSchema = new mongoose.Schema(
  {
    conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    type: { type: String, enum: ['text', 'image', 'system'], default: 'text' },
    text: { type: String, trim: true, maxlength: 2000, default: '' },
    image: {
      url: String,
      publicId: String, // Cloudinary public_id (or local file name) – needed to delete the file later
      width: Number,
      height: Number,
      provider: { type: String, enum: ['cloudinary', 'local'] },
    },
  },
  { timestamps: true }
);

// Message history: "messages of this chat, newest first" – also used for pagination
messageSchema.index({ conversation: 1, _id: -1 });

messageSchema.set('toJSON', { versionKey: false });

export const Message = mongoose.model('Message', messageSchema);
