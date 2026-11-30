import { NextRequest, NextResponse } from "next/server";
import { getAuthToken } from "@/lib/auth/session";

export async function GET(request: NextRequest) {
    const url = request.nextUrl.searchParams.get("url");

    if (!url) {
        return new NextResponse("Missing URL parameter", { status: 400 });
    }

    let targetUrl = url;

    // Normalizing Laravel localhost URLs for Node Fetch
    // If APP_URL lacks a port / resolves to ::1 instead of 127.0.0.1, Node fetch breaks.
    if (targetUrl.startsWith("http://localhost/") || targetUrl.startsWith("http://127.0.0.1/")) {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
        const parsed = new URL(targetUrl);
        targetUrl = `${apiUrl}${parsed.pathname}${parsed.search}`;
    } else if (targetUrl.startsWith("http://localhost:8000")) {
        targetUrl = targetUrl.replace("http://localhost:8000", "http://127.0.0.1:8000");
    }

    const inline = request.nextUrl.searchParams.get("inline") === "true";
    if (inline) {
        const parsedTarget = new URL(targetUrl);
        if (!parsedTarget.searchParams.has("inline")) {
            parsedTarget.searchParams.set("inline", "1");
            targetUrl = parsedTarget.toString();
        }
    }

    const token = await getAuthToken();
    const incomingRange = request.headers.get("range");
    const fetchHeaders: Record<string, string> = {};
    if (token) {
        fetchHeaders.Authorization = `Bearer ${token}`;
    }
    if (incomingRange) {
        fetchHeaders.Range = incomingRange;
    }

    try {
        const response = await fetch(targetUrl, {
            headers: fetchHeaders,
        });

        if (!response.ok && response.status !== 206) {
            throw new Error(`Failed to fetch file: ${response.status} ${response.statusText}`);
        }

        const contentType = response.headers.get("content-type");
        const contentDisposition = response.headers.get("content-disposition");
        const contentLength = response.headers.get("content-length");
        const contentRange = response.headers.get("content-range");
        const acceptRanges = response.headers.get("accept-ranges");

        const headers: Record<string, string> = {
            "Content-Type": contentType || "application/octet-stream",
            "Cache-Control": inline ? "private, max-age=3600" : "public, max-age=31536000, immutable",
        };

        if (contentLength) {
            headers["Content-Length"] = contentLength;
        }
        if (contentRange) {
            headers["Content-Range"] = contentRange;
        }
        if (acceptRanges) {
            headers["Accept-Ranges"] = acceptRanges;
        }

        if (inline) {
            headers["Content-Disposition"] = "inline";
        } else if (contentDisposition) {
            headers["Content-Disposition"] = contentDisposition;
        }

        return new NextResponse(response.body, {
            status: response.status,
            headers,
        });
    } catch (error) {
        console.error("Proxy error fetching file:", error);
        return new NextResponse("Error fetching file proxy", { status: 500 });
    }
}
