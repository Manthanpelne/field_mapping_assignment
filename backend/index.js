const express = require('express');
const cors = require('cors');
const {connection} = require("./db")
const Annotation = require("./models/annotationModel.js")

const app = express();
const port = 5000;

app.use(cors());

app.use(express.json());



// Endpoint to save bulk annotations.
// The client sends a POST request with an array of annotations.
app.post('/api/pdf-annotation-mappings/bulk/', async (req, res) => {
  try {
    const annotations = req.body;

    if (!Array.isArray(annotations) || annotations.length === 0) {
      return res.status(400).json({ message: 'Invalid input. Expected an array of annotations.' });
    }

    // Use the process and form ID from the first annotation
    const { process, form_id } = annotations[0];

    // First, delete any existing annotations for this form/process combination to prevent duplicates.
    await Annotation.deleteMany({ process, form_id });

    // Then, insert the new annotations.
    const result = await Annotation.insertMany(annotations);
    
    console.log(`Saved annotations for Process ID: ${process} and Form ID: ${form_id}. Documents inserted: ${result.length}`);
    res.status(200).json({ message: 'Annotations saved successfully!' });
  } catch (error) {
    console.error('Error saving annotations:', error);
    res.status(500).json({ message: 'An error occurred while saving annotations.' });
  }
});




//Endpoint to fetch annotations for a specific process and form ID.
// The client sends a POST request with the process_id and form_id.
app.post('/app_admin/api/fetch-create-table/', async (req, res) => {
  try {
    const { process_id, form_id } = req.body;

    if (!process_id || !form_id) {
      return res.status(400).json({ message: 'Process ID and Form ID are required.' });
    }
    
    // Find all annotations that match the process and form IDs.
    const savedAnnotations = await Annotation.find({ process: process_id, form_id: form_id }).exec();

    // Map the saved annotations to the required response format for the client.
    const formattedResponse = savedAnnotations.map(ann => ({
      id: ann.field_id,
      annotation: {
        bbox: {
          x1: ann.normalized_bbox[0],
          y1: ann.normalized_bbox[1],
          x2: ann.normalized_bbox[2],
          y2: ann.normalized_bbox[3],
        },
        page: ann.page,
        field_id: ann.field_id,
        field_name: ann.field_name,
        field_header: ann.field_header,
        process: ann.process,
        form_id: ann.form_id,
      },
      table_name: `table_${process_id}_qc`,
      field_name: ann.field_name,
      field_type: ann.field_type,
      max_length: ann.metadata.max_length,
      relation_type: '',
      related_table_name: '',
      related_field: '',
      group: 1,
      field_header: ann.field_header,
      placeholder: ann.field_header,
      required: ann.metadata.required,
      field_options: '[]',
      types: ann.field_type.toLowerCase().includes('date') ? 'date' : 'text',
      validation_code: null,
      required_if: null,
      regex_ptn: null,
      form_id: ann.form_id,
      process_id: ann.process,
    }));
    
    res.status(200).json(formattedResponse);
  } catch (error) {
    console.error('Error fetching annotations:', error);
    res.status(500).json({ message: 'An error occurred while fetching annotations.' });
  }
});



// Start the server and listen for incoming requests.
app.listen(port, async() => {
    await connection
  console.log(`Server is running at http://localhost:${port}`);
});