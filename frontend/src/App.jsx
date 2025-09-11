import React, { useState, useEffect, useRef } from 'react';

// API endpoints and other constants for the MERN stack
const API_BASE_URL = 'http://localhost:5000'; // Corrected to a full URL
const FETCH_API_PATH = '/app_admin/api/fetch-create-table/';
const SAVE_API_PATH = '/api/pdf-annotation-mappings/bulk/';

const App = () => {
    const [pdfDoc, setPdfDoc] = useState(null);
    const [pdfPages, setPdfPages] = useState([]);
    const [currentPage, setCurrentPage] = useState(1);
    const [mappings, setMappings] = useState([]);
    const [isDrawing, setIsDrawing] = useState(false);
    const [startPos, setStartPos] = useState({ x: 0, y: 0 });
    const [endPos, setEndPos] = useState({ x: 0, y: 0 });
    const [pageScale, setPageScale] = useState(1);
    const [isLoading, setIsLoading] = useState(false);
    const [currentSelection, setCurrentSelection] = useState(null);
    const [fieldDetails, setFieldDetails] = useState({
        name: '',
        header: '',
        type: 'CharField',
    });
    // State to hold the new required IDs from the backend
    const [processId, setProcessId] = useState('');
    const [formId, setFormId] = useState('');
    const [highlightedMapping, setHighlightedMapping] = useState(null); // New state to track the highlighted mapping

    const overlayCanvasRef = useRef(null);
    const pdfImageRef = useRef(null);

    const showToast = (message, type = 'info') => {
        const toastContainer = document.getElementById('toastContainer');
        const toast = document.createElement('div');
        const colorClass = type === 'success' ? 'bg-green-500' : type === 'error' ? 'bg-red-500' : 'bg-gray-800';
        toast.className = `toast p-4 rounded-md shadow-lg text-white font-medium mb-3 cursor-pointer ${colorClass} transition-opacity duration-300`;
        toast.textContent = message;
        toastContainer.appendChild(toast);
        setTimeout(() => {
            toast.classList.add('opacity-0');
            setTimeout(() => toast.remove(), 300);
        }, 5000);
    };

    // New function to fetch mappings from the MERN backend
    const fetchMappings = async () => {
        if (!processId || !formId) {
            setMappings([]);
            return;
        }

        setIsLoading(true);
        const fetchUrl = `${API_BASE_URL}${FETCH_API_PATH}`;
        console.log(`Fetching from: ${fetchUrl}`);
        try {
            const response = await fetch(fetchUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ process_id: processId, form_id: formId })
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.message || 'Failed to fetch mappings');
            }

            const data = await response.json();
            // Transform the backend data format to match the frontend's expected structure
            const transformedData = data.map(item => ({
                id: item.id, // using field_id from backend response
                field_name: item.field_name,
                field_header: item.field_header,
                field_type: item.field_type,
                page: item.annotation.page,
                // The frontend needs the bbox as an array
                bbox: [item.annotation.bbox.x1, item.annotation.bbox.y1, item.annotation.bbox.x2, item.annotation.bbox.y2],
                process: item.annotation.process,
                form_id: item.annotation.form_id,
            }));
            setMappings(transformedData);
        } catch (error) {
            console.error("Error fetching mappings:", error);
            showToast("Failed to load mappings. Ensure the backend is running and the IDs are correct.", "error");
        } finally {
            setIsLoading(false);
        }
    };
    
    // Fetch mappings whenever processId or formId changes
    useEffect(() => {
        fetchMappings();
    }, [processId, formId]);

    const handlePdfUpload = async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        setIsLoading(true);

        try {
            const arrayBuffer = await file.arrayBuffer();
            if (window.pdfjsLib) {
                const pdfDoc = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
                setPdfDoc(pdfDoc);
                const pages = [];
                for (let i = 1; i <= pdfDoc.numPages; i++) {
                    const page = await pdfDoc.getPage(i);
                    const viewport = page.getViewport({ scale: 1.0 });
                    const canvas = document.createElement('canvas');
                    const context = canvas.getContext('2d');
                    canvas.height = viewport.height;
                    canvas.width = viewport.width;
                    await page.render({ canvasContext: context, viewport: viewport }).promise;
                    pages.push({ dataUrl: canvas.toDataURL('image/jpeg'), originalWidth: viewport.width, originalHeight: viewport.height });
                }
                setPdfPages(pages);
                setCurrentPage(1);
                showToast('PDF uploaded and processed!', 'success');
            }
        } catch (error) {
            console.error("Error processing PDF:", error);
            showToast('Failed to process PDF. Please try a different file.', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    const renderAnnotations = (page, highlightMapping = null) => {
        const canvas = overlayCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const currentMappings = mappings.filter(m => m.page === page);
        currentMappings.forEach(mapping => {
            const bbox = mapping.bbox;
            const scale = pageScale;

            const drawX1 = bbox[0] * scale;
            const drawY1 = bbox[1] * scale;
            const drawWidth = (bbox[2] - bbox[0]) * scale;
            const drawHeight = (bbox[3] - bbox[1]) * scale;

            ctx.strokeStyle = '#2563eb';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);
            ctx.strokeRect(drawX1, drawY1, drawWidth, drawHeight);
        });

        if (highlightMapping) {
            const bbox = highlightMapping.bbox;
            const scale = pageScale;

            const drawX1 = bbox[0] * scale;
            const drawY1 = bbox[1] * scale;
            const drawWidth = (bbox[2] - bbox[0]) * scale;
            const drawHeight = (bbox[3] - bbox[1]) * scale;

            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 4;
            ctx.setLineDash([]);
            ctx.strokeRect(drawX1, drawY1, drawWidth, drawHeight);
        }
    };

    const changePage = (direction) => {
        const newPage = currentPage + direction;
        if (pdfDoc && newPage >= 1 && newPage <= pdfDoc.numPages) {
            setCurrentPage(newPage);
            setHighlightedMapping(null); // Clear highlight on page change
        }
    };

    const handleMouseDown = (e) => {
        const rect = overlayCanvasRef.current.getBoundingClientRect();
        const startX = e.clientX - rect.left;
        const startY = e.clientY - rect.top;
        setStartPos({ x: startX, y: startY });
        setIsDrawing(true);
        const ctx = overlayCanvasRef.current.getContext('2d');
        ctx.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height);
        setHighlightedMapping(null); // Clear highlight when a new drawing starts
    };

    const handleMouseMove = (e) => {
        if (!isDrawing) return;
        const rect = overlayCanvasRef.current.getBoundingClientRect();
        const endX = e.clientX - rect.left;
        const endY = e.clientY - rect.top;
        setEndPos({ x: endX, y: endY });

        const ctx = overlayCanvasRef.current.getContext('2d');
        ctx.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height);
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 2;
        // CORRECTED: Fixed the typo in the last argument
        ctx.strokeRect(startPos.x, startPos.y, endX - startPos.x, endY - startPos.y);
    };

    const handleMouseUp = () => {
        if (!isDrawing) return;
        setIsDrawing(false);
        const x1 = Math.min(startPos.x, endPos.x);
        const y1 = Math.min(startPos.y, endPos.y);
        const x2 = Math.max(startPos.x, endPos.x);
        const y2 = Math.max(startPos.y, endPos.y);

        const pageData = pdfPages[currentPage - 1];
        const originalX1 = x1 / pageScale;
        const originalY1 = y1 / pageScale;
        const originalX2 = x2 / pageScale;
        const originalY2 = y2 / pageScale;

        setCurrentSelection({
            bbox: [originalX1, originalY1, originalX2, originalY2],
            page: currentPage,
            scale: pageScale,
        });
    };

    // New function to save mapping to the MERN backend
    const saveMapping = async () => {
        if (!processId || !formId) {
            showToast('Please enter both Process ID and Form ID before saving a mapping.', 'error');
            return;
        }

        if (!currentSelection) {
            showToast('Please select a bounding box on the PDF first.', 'error');
            return;
        }

        if (!fieldDetails.name || !fieldDetails.header || !fieldDetails.type) {
            showToast('Please fill out all field details.', 'error');
            return;
        }

        setIsLoading(true);
        const saveUrl = `${API_BASE_URL}${SAVE_API_PATH}`;
        console.log(`Saving to: ${saveUrl}`);
        try {
            // The backend expects a specific format, so we map our state to it
            const payload = [{
                process: processId,
                form_id: formId,
                field_id: Date.now(), // Changed to a number to match the backend's expected type
                field_name: fieldDetails.name,
                field_header: fieldDetails.header,
                field_type: fieldDetails.type,
                // Moved page and scale to the top level of the object
                page: currentSelection.page, 
                scale: currentSelection.scale,
                annotation: {
                    bbox: {
                        x1: Math.round(currentSelection.bbox[0]),
                        y1: Math.round(currentSelection.bbox[1]),
                        x2: Math.round(currentSelection.bbox[2]),
                        y2: Math.round(currentSelection.bbox[3]),
                    },
                },
                metadata: {
                    max_length: 255, // Example placeholder
                    required: false, // Example placeholder
                },
            }];

            console.log("Payload being sent:", JSON.stringify(payload, null, 2));

            const response = await fetch(saveUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            console.log("Response Status:", response.status);

            if (!response.ok) {
                // Read the response as text to get a more specific error message from the server
                const errorText = await response.text();
                throw new Error(errorText || 'Failed to save mapping');
            }

            showToast('Mapping saved successfully!', 'success');

            // Refresh the list of mappings after a successful save
            await fetchMappings();

            // Reset form and selection
            setFieldDetails({ name: '', header: '', type: 'CharField' });
            setCurrentSelection(null);
            const ctx = overlayCanvasRef.current.getContext('2d');
            ctx.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height);
            setHighlightedMapping(null); // Clear highlight on successful save

        } catch (e) {
            console.error("Error saving mapping:", e);
            showToast('Failed to save mapping. Check console for errors.', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    const highlightMapping = (mapping) => {
        if (mapping.page !== currentPage) {
            setCurrentPage(mapping.page);
        }
        setHighlightedMapping(mapping);
    };

    // Consolidated effect for rendering
    useEffect(() => {
        const pageData = pdfPages[currentPage - 1];
        const imageElement = pdfImageRef.current;
        const canvasElement = overlayCanvasRef.current;

        if (!pageData || !imageElement || !canvasElement) return;

        // Set the image source
        imageElement.src = pageData.dataUrl;

        // Wait for the image to load before drawing
        imageElement.onload = () => {
            canvasElement.width = imageElement.clientWidth;
            canvasElement.height = imageElement.clientHeight;
            const newScale = imageElement.clientWidth / pageData.originalWidth;
            setPageScale(newScale);

            // Now, with the correct scale, render the annotations
            renderAnnotations(currentPage, highlightedMapping);
        };
        // This dependency array ensures the effect runs when page, mappings, or highlighted state change
    }, [currentPage, pdfPages, mappings, highlightedMapping]);


    useEffect(() => {
        // Load PDF.js from CDN
        const script = document.createElement('script');
        script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.min.js";
        script.onload = () => {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js`;
        };
        document.body.appendChild(script);
    }, []);

    const showPDFSection = pdfDoc !== null;

    return (
        <div className="bg-gray-50 text-gray-800 font-sans min-h-screen p-8">
            {/* Loading Overlay */}
            {isLoading && (
                <div className="fixed inset-0 bg-white bg-opacity-80 flex items-center justify-center z-50">
                    <div className="spinner-border animate-spin inline-block w-8 h-8 border-4 rounded-full text-blue-500"></div>
                    <span className="text-xl ml-4 font-medium text-gray-700">Loading...</span>
                </div>
            )}

            {/* Toast Container */}
            <div id="toastContainer" className="fixed bottom-4 left-1/2 transform -translate-x-1/2 z-50 flex flex-col items-center"></div>

            <header className="text-center mb-8">
                <h1 className="text-4xl font-bold text-blue-800">PDF Field Mapper (MERN)</h1>
                <p className="mt-2 text-lg text-gray-600">Map fields, generate bounding boxes, and manage annotations using a MERN stack backend.</p>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-7xl mx-auto">
                {/* Left Pane: PDF Viewer */}
                <div className="bg-white rounded-lg shadow-xl p-6 relative">
                    <h2 className="text-2xl font-semibold text-gray-700 mb-4">PDF Viewer</h2>
                    
                    {!showPDFSection && (
                        <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-gray-300 rounded-lg">
                            <p className="text-gray-500 mb-4">Upload a PDF to begin mapping fields.</p>
                        </div>
                    )}
                    
                    {showPDFSection && (
                        <>
                            <div className="relative rounded-lg shadow-inner overflow-hidden">
                                <img ref={pdfImageRef} className="w-full h-auto rounded-md shadow-md" draggable="false" />
                                <canvas
                                    ref={overlayCanvasRef}
                                    className="absolute top-0 left-0 w-full h-full cursor-crosshair"
                                    onMouseDown={handleMouseDown}
                                    onMouseMove={handleMouseMove}
                                    onMouseUp={handleMouseUp}
                                ></canvas>
                            </div>
                            
                            <div className="flex justify-between items-center mt-4">
                                <button onClick={() => changePage(-1)} className="bg-gray-200 text-gray-700 px-4 py-2 rounded-full hover:bg-gray-300 transition-colors duration-200" disabled={currentPage === 1}>&larr; Previous</button>
                                <span className="text-gray-600 font-medium">Page <span className="font-bold">{currentPage}</span> of <span className="font-bold">{pdfDoc?.numPages || 0}</span></span>
                                <button onClick={() => changePage(1)} className="bg-gray-200 text-gray-700 px-4 py-2 rounded-full hover:bg-gray-300 transition-colors duration-200" disabled={currentPage === pdfDoc?.numPages}>Next &rarr;</button>
                            </div>
                        </>
                    )}
                    <div className="mt-4 text-center">
                        <label className="bg-blue-600 text-white font-medium py-2 px-6 rounded-full cursor-pointer hover:bg-blue-700 transition-colors duration-200">
                            Upload PDF
                            <input type="file" onChange={handlePdfUpload} accept=".pdf" className="hidden" />
                        </label>
                    </div>
                </div>

                {/* Right Pane: Mapping Form and Mappings List */}
                <div className="bg-white rounded-lg shadow-xl p-6 flex flex-col space-y-8">
                    <div className="space-y-4">
                        <h2 className="text-2xl font-semibold text-gray-700">Required IDs</h2>
                        <div className="flex space-x-4">
                            <input
                                type="text"
                                placeholder="Enter Process ID"
                                value={processId}
                                onChange={(e) => setProcessId(e.target.value)}
                                className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                            />
                            <input
                                type="text"
                                placeholder="Enter Form ID"
                                value={formId}
                                onChange={(e) => setFormId(e.target.value)}
                                className="w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
                            />
                        </div>
                    </div>

                    {showPDFSection && (
                        <div className="space-y-4">
                            <h2 className="text-2xl font-semibold text-gray-700 mb-4">Field Details</h2>
                            <form id="mappingDetailsForm" className="space-y-4">
                                <div>
                                    <label htmlFor="field-name" className="block text-sm font-medium text-gray-700">Field Name</label>
                                    <input 
                                        type="text" 
                                        id="field-name" 
                                        value={fieldDetails.name}
                                        onChange={(e) => setFieldDetails({ ...fieldDetails, name: e.target.value })}
                                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 transition-colors duration-200"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="field-header" className="block text-sm font-medium text-gray-700">Field Header</label>
                                    <input 
                                        type="text" 
                                        id="field-header" 
                                        value={fieldDetails.header}
                                        onChange={(e) => setFieldDetails({ ...fieldDetails, header: e.target.value })}
                                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 transition-colors duration-200"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="field-type" className="block text-sm font-medium text-gray-700">Field Type</label>
                                    <select 
                                        id="field-type" 
                                        value={fieldDetails.type}
                                        onChange={(e) => setFieldDetails({ ...fieldDetails, type: e.target.value })}
                                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 transition-colors duration-200"
                                    >
                                        <option value="CharField">CharField</option>
                                        <option value="DateField">DateField</option>
                                        <option value="NumberField">NumberField</option>
                                    </select>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Bounding Box (x1, y1)</label>
                                        <div className="mt-1 flex space-x-2">
                                            <input type="text" value={currentSelection ? currentSelection.bbox[0].toFixed(2) : ''} className="block w-1/2 rounded-md border-gray-300 shadow-sm bg-gray-100" readOnly />
                                            <input type="text" value={currentSelection ? currentSelection.bbox[1].toFixed(2) : ''} className="block w-1/2 rounded-md border-gray-300 shadow-sm bg-gray-100" readOnly />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Bounding Box (x2, y2)</label>
                                        <div className="mt-1 flex space-x-2">
                                            <input type="text" value={currentSelection ? currentSelection.bbox[2].toFixed(2) : ''} className="block w-1/2 rounded-md border-gray-300 shadow-sm bg-gray-100" readOnly />
                                            <input type="text" value={currentSelection ? currentSelection.bbox[3].toFixed(2) : ''} className="block w-1/2 rounded-md border-gray-300 shadow-sm bg-gray-100" readOnly />
                                        </div>
                                    </div>
                                </div>
                                <div>
                                    <label htmlFor="field-page" className="block text-sm font-medium text-gray-700">Page</label>
                                    <input type="text" id="field-page" value={currentSelection?.page || ''} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm bg-gray-100" readOnly />
                                </div>
                                <div>
                                    <label htmlFor="field-scale" className="block text-sm font-medium text-gray-700">Scale</label>
                                    <input type="text" id="field-scale" value={currentSelection?.scale.toFixed(2) || ''} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm bg-gray-100" readOnly />
                                </div>
                                <button type="button" onClick={saveMapping} className="w-full bg-green-600 text-white font-medium py-3 rounded-md hover:bg-green-700 transition-colors duration-200">
                                    Save Mapping
                                </button>
                            </form>
                        </div>
                    )}
                    
                    <div id="mappingsList">
                        <h2 className="text-2xl font-semibold text-gray-700 mb-4">Saved Mappings</h2>
                        {mappings.length === 0 ? (
                            <p className="text-gray-500 italic">No mappings saved yet.</p>
                        ) : (
                            <ul className="space-y-2">
                                {mappings.map(mapping => (
                                    <li key={mapping.id} onClick={() => highlightMapping(mapping)} className="p-3 bg-gray-100 rounded-lg shadow-sm cursor-pointer hover:bg-gray-200 transition-colors duration-200">
                                        <div className="font-semibold text-blue-600">{mapping.field_name}</div>
                                        <div className="text-sm text-gray-700">{mapping.field_header}</div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default App;
