"""Shared macOS bundle metadata and launcher compilation."""

import subprocess


def document_types():
    identifiers = {
        "ab1": "local.sangervision.ab1",
        "abi": "local.sangervision.abi",
        "scf": "local.sangervision.scf",
    }
    return {
        "CFBundleDocumentTypes": [
            {
                "CFBundleTypeName": f"{ext.upper()} chromatogram",
                "CFBundleTypeRole": "Viewer",
                "LSHandlerRank": "Alternate",
                "LSItemContentTypes": [identifier],
                "CFBundleTypeExtensions": [ext],
            }
            for ext, identifier in identifiers.items()
        ],
        "UTImportedTypeDeclarations": [
            {
                "UTTypeIdentifier": identifier,
                "UTTypeDescription": f"{ext.upper()} chromatogram",
                "UTTypeConformsTo": ["public.data"],
                "UTTypeTagSpecification": {"public.filename-extension": [ext]},
            }
            for ext, identifier in identifiers.items()
        ],
    }


def compile_launcher(source, binary):
    subprocess.run(
        ["clang", "-arch", "arm64", "-fobjc-arc", "-framework", "Cocoa", str(source), "-o", str(binary)],
        check=True,
    )
