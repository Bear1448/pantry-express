Help me plan family dinners for these nights: {{open_nights}}

We feed {{headcount}} people, so write every recipe to serve {{headcount}}.
Weeknight dinners should take about an hour or less.

Set meals we already have (don't plan these nights): {{set_meals}}

We like:
{{likes}}

We don't like:
{{dislikes}}

Already in the house (use these where it makes sense):
{{have}}

We cooked these recently, so skip them and anything too close:
{{recent}}

Mix it up across the week: different proteins, at least one meatless night, at least one easy night.

Answer with JSON only, no other text, in exactly this shape:

{"nights": [{"date": "YYYY-MM-DD", "idea": "short name", "recipe": {"title": "", "servings": {{headcount}}, "difficulty": "easy|medium|hard", "makes_leftovers": false, "total_minutes": 0, "tags": [], "ingredients": ["one ingredient per line with amount"], "steps": ["one step per line"], "notes": ""}}]}
