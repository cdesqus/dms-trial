const { jsPDF } = require("jspdf");
const fs = require("fs");

const doc = new jsPDF();
doc.text("Hello world!", 10, 10);
const pdfData = doc.output();
const buffer = Buffer.from(pdfData, 'binary');

const pdfParse = require("pdf-parse");
pdfParse(buffer).then(data => {
    console.log("Extracted:", data.text);
});
