<#-- A Freemarker template for Context Mapper's own "generic" generator: one context file in, a
     Markdown glossary out. It shows that the definitions can be got out of CML with the official
     tooling alone, though only through a template somebody has to write and keep.
     Run it with: node clarity.mjs cml-generate -->
<#list boundedContexts as bc>
# ${bc.name}

${(bc.domainVisionStatement!"")?replace("\\s+", " ", "r")}
<#list bc.aggregates as aggregate>

## ${aggregate.doc!aggregate.name}
<#list aggregate.domainObjects as object>

### ${object.name}<#if instanceOf(object, Entity)> (Entity)<#elseif instanceOf(object, ValueObject)> (ValueObject)<#elseif instanceOf(object, DomainEvent)> (DomainEvent)<#elseif instanceOf(object, CommandEvent)> (Command)</#if>

${(object.doc!"")?replace("\\s+", " ", "r")}
<#if object.hint??>

_${object.hint}_
</#if>
<#list object.references>

<#items as reference>
- ${reference.hint!"references"} ${reference.domainObjectType.name}<#if reference.associationLabel??>: "${reference.associationLabel}"</#if>
</#items>
</#list>
</#list>
</#list>
</#list>
