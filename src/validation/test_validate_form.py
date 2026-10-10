
import unittest

from validate_form import validate_form


class TestFormValidator(unittest.TestCase):

    def setUp(self):
        self.valid_form = {
            "formTitle": "Test Form",
            "components": [
                {
                    "type": "textfield",
                    "key": "fullName",
                    "label": "Full Name",
                    "required": True,
                    "sourcePage": 1,
                    "needsReview": False
                }
            ]
        }

    def test_valid_form(self):
        errors = validate_form(self.valid_form)
        self.assertEqual(errors, [])

    def test_missing_title(self):
        del self.valid_form["formTitle"]
        errors = validate_form(self.valid_form)
        self.assertTrue(errors)

    def test_unsupported_component(self):
        self.valid_form["components"][0]["type"] = "unknown"
        errors = validate_form(self.valid_form)
        self.assertTrue(errors)

    def test_duplicate_keys(self):
        duplicate = self.valid_form["components"][0].copy()
        self.valid_form["components"].append(duplicate)
        errors = validate_form(self.valid_form)
        self.assertTrue(any("duplicate key" in e for e in errors))

    def test_invalid_required_flag(self):
        self.valid_form["components"][0]["required"] = "yes"
        errors = validate_form(self.valid_form)
        self.assertTrue(errors)

    def test_invalid_source_page(self):
        self.valid_form["components"][0]["sourcePage"] = 0
        errors = validate_form(self.valid_form)
        self.assertTrue(errors)

    def test_missing_label(self):
        del self.valid_form["components"][0]["label"]
        errors = validate_form(self.valid_form)
        self.assertTrue(errors)


if __name__ == "__main__":
    unittest.main()
