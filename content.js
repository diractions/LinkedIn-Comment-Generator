const observer = new MutationObserver(() => {
    document.querySelectorAll(".tiptap.ProseMirror:not([data-mutated])")
        .forEach((editor) => {
            editor.setAttribute("data-mutated", "true");
            addSuggestionButton(editor);
        });
});

observer.observe(document.body, { childList: true, subtree: true });

const addSuggestionButton = (editor) => {
    const button = document.createElement("button");
    button.classList.add(
        "artdeco-button",
        "artdeco-button--muted",
        "artdeco-button--tertiary",
        "artdeco-button--circle"
    );
    button.type = "button";
    button.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-lightbulb-fill" viewBox="0 0 16 16"><path d="M2 6a6 6 0 1 1 10.174 4.31c-.203.196-.359.4-.453.619l-.762 1.769A.5.5 0 0 1 10.5 13h-5a.5.5 0 0 1-.46-.302l-.761-1.77a2 2 0 0 0-.453-.618A5.98 5.98 0 0 1 2 6m3 8.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1l-.224.447a1 1 0 0 1-.894.553H6.618a1 1 0 0 1-.894-.553L5.5 15a.5.5 0 0 1-.5-.5"/></svg>';
    button.addEventListener("click", async () => {
        const suggestion = await fetchSuggestion(createPrompt(editor));
        editor.focus();
        editor.innerHTML = `<p>${suggestion}</p>`;
        editor.dispatchEvent(new InputEvent("input", { bubbles: true }));
    });
    editor.parentElement.appendChild(button);
};

const _apiKey = () =>
    new Promise((resolve) =>
        chrome.storage.sync.get({ apiKey: "" }, (items) => resolve(items.apiKey))
    );

const fetchSuggestion = async (prompt) => {
    const apiKey = await _apiKey();
    if (!apiKey) {
        return "";
    }
    const response = await fetch("https://api.perplexity.ai/chat/completions", {
        method: "POST",
        body: JSON.stringify({
            model: "sonar",
            max_tokens: 256,
            messages: [
                {
                    role: "system",
                    content: "You are an assistant, that writes replies to LinkedIn posts to other persons. Use the same language as of the text of the post you are recieving in the user's prompt. Please sound like a human being. Don't use hashtags, use emojis occasionally, don't repeat too many of the exact words, but simply create a brief and positive reply.  Maybe add something to the discussion. Be creative! You may mention the name of the author, if it's the name of a natural person. Don't mention the name if it's the name of a company or a LinkedIn group.",
                },
                {
                    role: "user",
                    content: prompt,
                },
            ],
        }),
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`,
        },
    });
    return (await response.json()).choices[0].message.content.trim();
};

const createPrompt = (editor) => {
    // Walk up to find the expanded comments element, then use its parent as the full post container
    let el = editor.parentElement;
    let postContainer = null;
    while (el && el !== document.body) {
        if ((el.getAttribute('componentkey') || '').startsWith('expanded')) {
            postContainer = el.parentElement;
            break;
        }
        el = el.parentElement;
    }

    const text = postContainer?.querySelector('[data-testid="expandable-text-box"]')?.innerText;
    const author = postContainer?.querySelector('[aria-label^="Follow "]')
        ?.getAttribute('aria-label')?.replace('Follow ', '');

    let prompt = `${author} wrote: ${text}`;

    // Check if replying to a comment (editor is nested inside a comment item)
    const commentItemEl = postContainer
        ? (() => {
            let e = editor.parentElement;
            while (e && e !== postContainer) {
                if ((e.getAttribute('data-testid') || '').includes('comment')) return e;
                e = e.parentElement;
            }
            return null;
        })()
        : null;

    if (commentItemEl) {
        const commentText = commentItemEl.querySelector('[data-testid="expandable-text-box"]')?.innerText;
        const commentAuthor = commentItemEl.querySelector('[aria-label^="Follow "]')
            ?.getAttribute('aria-label')?.replace('Follow ', '');
        prompt += `\n${commentAuthor} replied: ${commentText}\nPlease write a reply to the reply with a maximum of 20 words.`;
    } else {
        prompt += `\nPlease write a reply to this post with a maximum of 40 words.`;
    }

    return prompt;
};
