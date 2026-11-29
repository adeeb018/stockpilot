
from html import escape

import httpx

from app.core.config import get_settings


class EmailService:

    RESEND_URL = "https://api.resend.com/emails"

    @classmethod
    async def send_invitation(
        cls,
        recipient: str,
        organization_name: str,
        inviter_name: str,
        role_name: str,
        invitation_url: str,
    ) -> None:

        settings = get_settings()

        if not settings.resend_api_key:
            raise RuntimeError(
                "RESEND_API_KEY is not configured"
            )

        safe_org = escape(organization_name)
        safe_inviter = escape(inviter_name)
        safe_role = escape(role_name)
        safe_url = escape(invitation_url, quote=True)

        html_content = f"""
        <!DOCTYPE html>
        <html>
        <body style="
            font-family: Arial, sans-serif;
            background: #f5f5f5;
            padding: 30px;
        ">
            <div style="
                max-width: 560px;
                margin: auto;
                background: white;
                padding: 32px;
                border-radius: 10px;
            ">
                <h2>You've been invited to StockPilot</h2>

                <p>Hello,</p>

                <p>
                    <strong>{safe_inviter}</strong>
                    has invited you to join
                    <strong>{safe_org}</strong>.
                </p>

                <p>
                    Your assigned role is:
                    <strong>{safe_role}</strong>
                </p>

                <p>
                    Accept the invitation and create your account
                    using the button below.
                </p>

                <a href="{safe_url}"
                   style="
                    display: inline-block;
                    background: #2563eb;
                    color: white;
                    padding: 12px 22px;
                    text-decoration: none;
                    border-radius: 6px;
                    margin: 15px 0;
                   ">
                    Accept Invitation
                </a>

                <p>
                    This invitation expires in 24 hours.
                </p>

                <p>
                    If you weren't expecting this invitation,
                    you can safely ignore this email.
                </p>

                <hr>

                <p style="font-size: 12px; color: #777;">
                    StockPilot - Inventory Management Platform
                </p>
            </div>
        </body>
        </html>
        """

        text_content = (
            f"{inviter_name} invited you to join "
            f"{organization_name} as {role_name}.\n\n"
            f"Accept your invitation:\n{invitation_url}\n\n"
            "This invitation expires in 24 hours."
        )

        payload = {
            "from": settings.email_from,
            "to": [recipient],
            "subject": "You've been invited to join StockPilot",
            "html": html_content,
            "text": text_content,
        }

        headers = {
            "Authorization": f"Bearer {settings.resend_api_key}",
            "Content-Type": "application/json",
        }

        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(
                cls.RESEND_URL,
                json=payload,
                headers=headers,
            )

        if response.status_code not in (200, 201):
            raise RuntimeError(
                f"Resend email request failed: HTTP "
                f"{response.status_code}"
            )
