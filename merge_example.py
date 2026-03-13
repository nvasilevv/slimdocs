"""
Example: Merge a template document and download as PDF.

Usage:
    # Using a local template (internal document ID from the dashboard):
    python merge_example.py --template-id abc-123-def

    # Using a Google Doc URL directly:
    python merge_example.py --google-doc-url "https://docs.google.com/document/d/DOC_ID/edit"

    # With a signature image:
    python merge_example.py --template-id abc-123-def --signature /path/to/signature.png

    # Output as JSON (creates document, returns link) instead of PDF:
    python merge_example.py --template-id abc-123-def --format json
"""

import argparse
import base64
import json
import sys
from pathlib import Path

import requests

BASE_URL = "http://localhost:3001"


def login(email: str, password: str) -> str:
    """Login and return JWT token."""
    resp = requests.post(f"{BASE_URL}/api/auth/login", json={
        "email": email,
        "password": password,
    })
    resp.raise_for_status()
    token = resp.json()["token"]
    print(f"Logged in as {email}")
    return token


def list_templates(token: str) -> list:
    """List all documents that contain {{placeholders}}."""
    resp = requests.get(f"{BASE_URL}/api/merge/templates", headers={
        "Authorization": f"Bearer {token}",
    })
    resp.raise_for_status()
    return resp.json()


def preview(token: str, *, template_id: str = None, google_doc_url: str = None) -> dict:
    """Fetch template and detect placeholders."""
    body = {}
    if template_id:
        body["templateId"] = template_id
    elif google_doc_url:
        body["googleDocUrl"] = google_doc_url

    resp = requests.post(f"{BASE_URL}/api/merge/preview", headers={
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }, json=body)
    resp.raise_for_status()
    return resp.json()


def merge(
    token: str,
    *,
    template_id: str = None,
    google_doc_url: str = None,
    replacements: dict = None,
    signatures: dict = None,
    output_format: str = "pdf",
    title: str = None,
) -> bytes | dict:
    """
    Merge a template with replacements and optionally signatures.

    Returns:
        - If format="pdf": raw PDF bytes
        - If format="json": dict with {id, title, url, ...}
    """
    body = {}
    if template_id:
        body["templateId"] = template_id
    elif google_doc_url:
        body["googleDocUrl"] = google_doc_url

    if replacements:
        body["replacements"] = replacements
    if signatures:
        body["signatures"] = signatures
    if title:
        body["title"] = title
    body["format"] = output_format

    resp = requests.post(f"{BASE_URL}/api/merge", headers={
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }, json=body)
    resp.raise_for_status()

    if output_format == "pdf":
        return resp.content  # raw PDF bytes
    return resp.json()


def load_signature(path: str) -> str:
    """Read an image file and return a data URI."""
    data = Path(path).read_bytes()
    b64 = base64.b64encode(data).decode()
    suffix = Path(path).suffix.lower()
    mime = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg"}.get(
        suffix.lstrip("."), "image/png"
    )
    return f"data:{mime};base64,{b64}"


def main():
    parser = argparse.ArgumentParser(description="Merge a document template and download as PDF")
    parser.add_argument("--email", default="test@test.com", help="Login email")
    parser.add_argument("--password", default="test123", help="Login password")
    parser.add_argument("--template-id", help="Internal document ID (from dashboard)")
    parser.add_argument("--google-doc-url", help="Google Doc URL (alternative to template-id)")
    parser.add_argument("--signature", help="Path to signature PNG file")
    parser.add_argument("--format", default="pdf", choices=["pdf", "json"], help="Output format")
    parser.add_argument("--output", default="merged.pdf", help="Output filename (for PDF)")
    parser.add_argument("--list-templates", action="store_true", help="List available templates and exit")
    parser.add_argument("--replacements", help='JSON string of replacements, e.g. \'{"name": "John"}\'')
    args = parser.parse_args()

    # Login
    token = login(args.email, args.password)

    # List templates mode
    if args.list_templates:
        templates = list_templates(token)
        if not templates:
            print("No templates found. Create a document with {{placeholders}} first.")
            return
        print(f"\n{'ID':<40} {'Title':<30} Placeholders")
        print("-" * 100)
        for t in templates:
            phs = ", ".join(t["placeholders"])
            print(f"{t['id']:<40} {t['title']:<30} {phs}")
        return

    # Need either template-id or google-doc-url
    if not args.template_id and not args.google_doc_url:
        print("Error: provide --template-id or --google-doc-url")
        print("Use --list-templates to see available templates")
        sys.exit(1)

    # Preview to see placeholders
    preview_data = preview(
        token,
        template_id=args.template_id,
        google_doc_url=args.google_doc_url,
    )
    placeholders = preview_data.get("placeholders", [])
    print(f"\nTemplate: {preview_data['title']}")
    print(f"Placeholders: {', '.join(placeholders) if placeholders else '(none)'}")

    # Build replacements
    replacements = {}
    if args.replacements:
        replacements = json.loads(args.replacements)
    else:
        # Interactive: prompt for each placeholder
        print()
        for ph in placeholders:
            if ph.lower() in ("signature", "sign", "stamp", "logo"):
                continue  # handled by --signature flag
            value = input(f"  {ph}: ")
            if value:
                replacements[ph] = value

    # Build signatures
    signatures = {}
    if args.signature:
        sig_data = load_signature(args.signature)
        # Use the first image-like placeholder, or default to "signature"
        sig_key = next(
            (ph for ph in placeholders if any(w in ph.lower() for w in ("sign", "stamp", "logo", "image"))),
            "signature",
        )
        signatures[sig_key] = sig_data
        print(f"  {sig_key}: [uploaded {Path(args.signature).name}]")

    if not replacements and not signatures:
        print("Error: no replacements or signatures provided")
        sys.exit(1)

    # Merge
    print(f"\nMerging (format={args.format})...")
    result = merge(
        token,
        template_id=args.template_id,
        google_doc_url=args.google_doc_url,
        replacements=replacements or None,
        signatures=signatures or None,
        output_format=args.format,
    )

    if args.format == "pdf":
        Path(args.output).write_bytes(result)
        print(f"Saved to {args.output} ({len(result)} bytes)")
    else:
        print(f"Document created:")
        print(f"  ID:    {result['id']}")
        print(f"  Title: {result['title']}")
        print(f"  URL:   {result['url']}")


if __name__ == "__main__":
    main()
