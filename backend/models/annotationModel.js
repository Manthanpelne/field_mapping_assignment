// Define the Annotation Schema
const mongoose = require("mongoose")


const AnnotationSchema = new mongoose.Schema({
  process: { type: Number, required: true },
  form_id: { type: Number, required: true },
  field_id: { type: Number, required: true },
  field_name: { type: String, required: true },
  field_header: { type: String, required: true },
  // Bounding box coordinates, stored as an array of numbers
  normalized_bbox: { type: [Number], required: true },
  page: { type: Number, required: true },
  scale: { type: Number, required: true },
  field_type: { type: String, required: true },
  metadata: {
    required: Boolean,
    max_length: Number,
  },
});

// Create a Mongoose Model from the schema
const Annotation = mongoose.model('Annotation', AnnotationSchema);

module.exports = Annotation