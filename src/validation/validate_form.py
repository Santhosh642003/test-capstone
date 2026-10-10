
import json
import sys
from pathlib import Path

SUPPORTED_TYPES = {
    "textfield", "textarea", "number", "currency",
    "datetime", "radio", "selectboxes", "select",
    "checkbox", "signature", "datagrid", "panel",
    "fieldset", "content"
}


def validate_form(data):
    errors = []

    if not isinstance(data, dict):
        return ["Form must be a JSON object."]

    if not isinstance(data.get("formTitle"), str):
        errors.append("formTitle must be a string.")

    components = data.get("components")
    if not isinstance(components, list):
        return errors + ["components must be an array."]

    seen_keys = set()

    for index, component in enumerate(components):
        prefix = f"components[{index}]"

        if not isinstance(component, dict):
            errors.append(f"{prefix} must be an object.")
            continue

        component_type = component.get("type")
        if component_type not in SUPPORTED_TYPES:
            errors.append(f"{prefix}: unsupported component type.")

        key = component.get("key")
        if not isinstance(key, str) or not key.strip():
            errors.append(f"{prefix}: missing or invalid key.")
        elif key in seen_keys:
            errors.append(f"{prefix}: duplicate key '{key}'.")
        else:
            seen_keys.add(key)

        label = component.get("label")
        if not isinstance(label, str) or not label.strip():
            errors.append(f"{prefix}: missing or invalid label.")

        if not isinstance(component.get("required"), bool):
            errors.append(f"{prefix}: required must be boolean.")

        page = component.get("sourcePage")
        if type(page) is not int or page < 1:
            errors.append(f"{prefix}: sourcePage must be a positive integer.")

        if not isinstance(component.get("needsReview"), bool):
            errors.append(f"{prefix}: needsReview must be boolean.")

    return errors


def main():
    if len(sys.argv) != 2:
        print("Usage: python validate_form.py <json_file>")
        sys.exit(2)

    file_path = Path(sys.argv[1])

    try:
        with file_path.open("r", encoding="utf-8") as file:
            data = json.load(file)
    except (OSError, json.JSONDecodeError) as error:
        print(f"Unable to load JSON: {error}")
        sys.exit(1)

    errors = validate_form(data)

    if errors:
        print("VALIDATION FAILED")
        for error in errors:
            print(f"- {error}")
        sys.exit(1)

    print("VALIDATION PASSED")


if __name__ == "__main__":
    main()
