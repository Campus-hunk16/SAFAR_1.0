import { z } from 'zod';

export const PACKING_CATEGORIES = ['clothing', 'toiletries', 'documents', 'electronics', 'health', 'accessories', 'other'] as const;
export type PackingCategory = (typeof PACKING_CATEGORIES)[number];

const name = z.string().trim().min(1, 'Item name is required').max(150);
const quantity = z.coerce.number().int().min(1).max(99);

export const createPackingItemSchema = z.object({
  category: z.enum(PACKING_CATEGORIES, { error: 'Choose a category' }),
  name,
  quantity: quantity.default(1),
});

export const updatePackingItemSchema = z
  .object({
    category: z.enum(PACKING_CATEGORIES),
    name,
    quantity,
    isPacked: z.boolean(),
  })
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Nothing to update' });

export const packingIdSchema = z.uuid('Invalid packing item id');

/** What Gemini must return for a packing list. */
export const aiPackingSchema = z.object({
  items: z
    .array(
      z.object({
        category: z.enum(PACKING_CATEGORIES),
        name: z.string().trim().min(2).max(150),
        quantity: z.number().int().min(1).max(30),
      }),
    )
    .min(8)
    .max(60),
});

export const packingJsonSchema = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: [...PACKING_CATEGORIES] },
          name: { type: 'string', description: 'Short item name, e.g. "Light cotton kurta" or "Aadhaar card (original)".' },
          quantity: { type: 'integer' },
        },
        required: ['category', 'name', 'quantity'],
      },
    },
  },
  required: ['items'],
} as const;

export type CreatePackingItemInput = z.infer<typeof createPackingItemSchema>;
export type UpdatePackingItemInput = z.infer<typeof updatePackingItemSchema>;
