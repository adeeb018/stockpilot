
import asyncio
from uuid import uuid4

from app.ai.conversation.manager import ConversationMemory
from app.ai.understanding.query_rewriter import QueryRewriter


async def main():
    memory = ConversationMemory(
        conversation_id=uuid4(),
        title="Inventory analysis",
        summary="The user is investigating low-stock products.",
        messages=[
            {
                "role": "user",
                "content": "Show me products with low stock.",
            },
            {
                "role": "assistant",
                "content": (
                    "There are five low-stock products: "
                    "Product A, Product B, Product C, Product D, and Product E."
                ),
            },
            {
                "role": "user",
                "content": "Which one has the lowest quantity?",
            },
            {
                "role": "assistant",
                "content": "Product A has the lowest quantity.",
            },
        ],
    )

    rewriter = QueryRewriter()

    result = await rewriter.rewrite(
        user_query="What is its warehouse?",
        memory=memory,
    )

    print("Original question:", result.original_query)
    print("Rewritten question:", result.standalone_query)
    print("Is follow-up:", result.is_follow_up)
    print("Needs clarification:", result.needs_clarification)
    print("Clarification:", result.clarification_question)


if __name__ == "__main__":
    asyncio.run(main())
