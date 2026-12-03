/**
 * Minimal RFC-4180 reader: quoted fields, doubled quotes, newlines inside
 * quotes, CRLF. Sheet exports carry multi-line cells (a student's repo list is
 * one cell with one repo per line), so splitting on "\n" is not an option.
 */
export function parseCsv(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = "";
    let quoted = false;

    for (let i = 0; i < text.length; i++) {
        const char = text[i];

        if (quoted) {
            if (char === '"') {
                if (text[i + 1] === '"') {
                    field += '"';
                    i++;
                } else {
                    quoted = false;
                }
            } else {
                field += char;
            }
            continue;
        }

        if (char === '"') {
            quoted = true;
        } else if (char === ",") {
            row.push(field);
            field = "";
        } else if (char === "\n" || char === "\r") {
            if (char === "\r" && text[i + 1] === "\n") i++;
            row.push(field);
            rows.push(row);
            row = [];
            field = "";
        } else {
            field += char;
        }
    }

    if (field !== "" || row.length > 0) {
        row.push(field);
        rows.push(row);
    }
    return rows;
}

/** Rows keyed by header. Rows shorter than the header get empty strings. */
export function parseCsvRecords(text: string): Record<string, string>[] {
    const rows = parseCsv(text);
    const header = rows[0] ?? [];
    return rows.slice(1).map((cells) => {
        const record: Record<string, string> = {};
        header.forEach((name, index) => {
            if (name) record[name] = cells[index] ?? "";
        });
        return record;
    });
}
