
import unittest
from convert_to_formio import convert_form


class TestFormioConverter(unittest.TestCase):

    def setUp(self):
        self.form = {
            "formTitle": "Example Form",
            "components": [
                {
                    "type": "textfield",
                    "key": "name",
                    "label": "Name",
                    "required": True,
                    "sourcePage": 1,
                    "needsReview": False
                }
            ]
        }

    def test_conversion(self):
        result = convert_form(self.form)
        self.assertEqual(result["display"], "form")
        self.assertEqual(result["title"], "Example Form")
        self.assertEqual(result["components"][0]["type"], "textfield")

    def test_required_mapping(self):
        result = convert_form(self.form)
        self.assertTrue(
            result["components"][0]["validate"]["required"]
        )

    def test_invalid_input(self):
        self.form["components"][0]["type"] = "invalid"
        with self.assertRaises(ValueError):
            convert_form(self.form)


if __name__ == "__main__":
    unittest.main()
