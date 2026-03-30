using Microsoft.Extensions.FileProviders;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

var rootProvider = new PhysicalFileProvider(builder.Environment.ContentRootPath);

// Serve index.html from the project root and static assets alongside it.
app.UseDefaultFiles(new DefaultFilesOptions
{
    FileProvider = rootProvider,
    RequestPath = ""
});

app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = rootProvider,
    RequestPath = ""
});

app.Run();
