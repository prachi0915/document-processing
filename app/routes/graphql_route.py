"""
app/routes/graphql_route.py
───────────────────────────
Mounts the Strawberry GraphQL router (includes GraphiQL playground).
Compatible with strawberry-graphql >= 0.209 (graphql_ide API).
"""
from strawberry.fastapi import GraphQLRouter

from app.graphql_schema.schema import schema

from app.graphql_schema.schema import schema
from app.graphql_schema.context import get_context

# graphql_ide defaults to "graphiql" — enables the interactive playground.
# multipart_uploads_enabled is required in strawberry >= 0.214 to accept
# multipart/form-data requests (GraphQL multipart request spec for file uploads).
graphql_router = GraphQLRouter(schema=schema, context_getter=get_context)
