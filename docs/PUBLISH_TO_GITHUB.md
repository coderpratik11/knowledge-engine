# Publish the prototype to GitHub

The repository is `https://github.com/coderpratik11/knowledge-engine`.

## Windows PowerShell

1. Download `knowledge-engine-prototype.zip` from the ChatGPT conversation.
2. Open PowerShell in the folder where the ZIP was downloaded.
3. Run the following commands (adjust the ZIP path if you saved it elsewhere):

```powershell
git clone https://github.com/coderpratik11/knowledge-engine.git
Expand-Archive .\knowledge-engine-prototype.zip -DestinationPath .\ke-unpacked -Force
Copy-Item .\ke-unpacked\knowledge-engine-prototype\* .\knowledge-engine\ -Recurse -Force
Set-Location .\knowledge-engine
git add .
git commit -m "Add Knowledge Engine prototype v0.1"
git push origin main
```

## Enable GitHub Pages

After the push completes:

1. Open the repository's **Settings → Pages**.
2. Under **Build and deployment**, select **GitHub Actions** as the source.
3. Open the **Actions** tab and verify that **Deploy Knowledge Engine** completes successfully.

The expected website address is:

`https://coderpratik11.github.io/knowledge-engine/`

The first deployment can take a few minutes. Do not publish secrets, private notes, credentials, or personal data in this public repository.
