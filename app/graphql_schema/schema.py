"""
app/graphql_schema/schema.py
────────────────────────────
Assembles the Strawberry schema from Query and Mutation.
Compatible with strawberry-graphql >= 0.227.
"""
import strawberry
from strawberry.file_uploads import Upload

from app.graphql_schema.queries import Query
from app.graphql_schema.mutations import Mutation

schema = strawberry.Schema(
    query=Query,
    mutation=Mutation,
)
