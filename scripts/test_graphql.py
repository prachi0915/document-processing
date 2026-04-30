import httpx
import asyncio

async def test_graphql():
    query = """
    mutation {
        login(username: "admin", password: "adminpassword") {
            token
            user {
                id
                username
                role
            }
        }
    }
    """
    async with httpx.AsyncClient() as client:
        try:
            r = await client.post("http://localhost:8000/graphql", json={"query": query})
            print(f"Status: {r.status_code}")
            print(f"Response: {r.text}")
        except Exception as e:
            print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(test_graphql())
