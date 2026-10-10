
import json
import sys
from pathlib import Path

from validate_form import validate_form


def convert_component(component):
    component_type = component["type"]

    result = {
        "type": component_type,
        "key": component["key"],
        "label": component["label"],
        "input": component_type not in {"panel", "fieldset", "content"},
        "validate": {
            "required": component["required"]
        }
    }

    if component_type == "content":
        result["html"] = component["label"]

    if component_type in {"panel", "fieldset", "datagrid"}:
        result["components"] = []

    if component_type in {"select", "radio"}:
        result["data"] = {"values": []} if component_type == "select" else None
        if component_type == "radio":
            result.pop("data")
        result["values"] = [] if component_type == "radio" else result.get("values", [])

    if component_type == "selectboxes":
        result["values"] = []

    return result


def convert_form(data):
    errors = validate_form(data)

    if errors:
        raise ValueError("Invalid input:\n" + "\n".join(errors))

    return {
        "display": "form",
        "title": data["formTitle"],
        "components": [
            convert_component(component)
            for component in data["components"]
        ]
    }


def main():
    if len(sys.argv) != 3:
        print("Usage: python convert_to_formio.py INPUT.json OUTPUT.json")
        sys.exit(2)

    input_path = Path(sys.argv[1])
    output_path = Path(sys.argv[2])

    try:
        data = json.loads(input_path.read_text(encoding="utf-8"))
        result = convert_form(data)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_text(
            json.dumps(result, indent=2),
            encoding="utf-8"
        )
    except (OSError, ValueError, json.JSONDecodeError) as error:
        print(f"Conversion failed: {error}")
        sys.exit(1)

    print(f"Form.io JSON generated: {output_path}")


if __name__ == "__main__":
    main()
