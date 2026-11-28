.PHONY: dev down test deploy

dev:
	docker compose -f compose.dev.yaml up --build

down:
	docker compose -f compose.dev.yaml down

test:
	@set -eu; \
	project=saas-bootstrap-test-$$$$; \
	trap 'docker compose -p "$$project" -f compose.test.yaml down --volumes --remove-orphans' EXIT; \
	docker compose -p "$$project" -f compose.test.yaml run --build --rm test

deploy:
	bash scripts/deploy.sh "$(VERSION)"
