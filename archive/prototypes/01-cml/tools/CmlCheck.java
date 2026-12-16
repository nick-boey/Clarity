// Runs the real Context Mapper parser, linker and validators over CML files and prints what they
// found as JSON, together with a plain dump of the model as the official parser read it.
// `node clarity.mjs cml-validate` compiles and runs this, then compares the dump with what the
// JavaScript reader in cml.mjs made of the same files.
//
// The stock `cm validate` command only reports syntax errors: it never resolves references and
// never runs the validators. This harness does both, as the Eclipse and VS Code plug-ins do.
//
// Needs the jars of context-mapper-cli 6.12.0 on the class path (see tools/install.mjs).

import java.io.File;
import java.util.ArrayList;
import java.util.List;

import org.contextmapper.dsl.ContextMappingDSLStandaloneSetup;
import org.contextmapper.dsl.contextMappingDSL.Aggregate;
import org.contextmapper.dsl.contextMappingDSL.BoundedContext;
import org.contextmapper.dsl.contextMappingDSL.ContextMap;
import org.contextmapper.dsl.contextMappingDSL.ContextMappingModel;
import org.contextmapper.dsl.contextMappingDSL.CustomerSupplierRelationship;
import org.contextmapper.dsl.contextMappingDSL.Domain;
import org.contextmapper.dsl.contextMappingDSL.DomainPart;
import org.contextmapper.dsl.contextMappingDSL.Partnership;
import org.contextmapper.dsl.contextMappingDSL.Relationship;
import org.contextmapper.dsl.contextMappingDSL.Subdomain;
import org.contextmapper.dsl.contextMappingDSL.SymmetricRelationship;
import org.contextmapper.dsl.contextMappingDSL.UpstreamDownstreamRelationship;
import org.contextmapper.tactic.dsl.tacticdsl.DomainObject;
import org.contextmapper.tactic.dsl.tacticdsl.Reference;
import org.contextmapper.tactic.dsl.tacticdsl.SimpleDomainObject;
import org.eclipse.emf.common.util.URI;
import org.eclipse.emf.ecore.EObject;
import org.eclipse.emf.ecore.EStructuralFeature;
import org.eclipse.emf.ecore.resource.Resource;
import org.eclipse.emf.ecore.util.EcoreUtil;
import org.eclipse.xtext.EcoreUtil2;
import org.eclipse.xtext.nodemodel.ICompositeNode;
import org.eclipse.xtext.nodemodel.util.NodeModelUtils;
import org.eclipse.xtext.resource.XtextResourceSet;
import org.eclipse.xtext.util.CancelIndicator;
import org.eclipse.xtext.validation.CheckMode;
import org.eclipse.xtext.validation.IResourceValidator;
import org.eclipse.xtext.validation.Issue;

import com.google.inject.Injector;

public class CmlCheck {

  public static void main(String[] args) throws Exception {
    long started = System.currentTimeMillis();
    // Xtext logs an INFO line per cross-reference to standard output; keep that out of the JSON.
    org.apache.log4j.Logger.getRootLogger().setLevel(org.apache.log4j.Level.ERROR);
    org.apache.log4j.Logger.getLogger("org.eclipse.xtext").setLevel(org.apache.log4j.Level.ERROR);
    Injector injector = new ContextMappingDSLStandaloneSetup().createInjectorAndDoEMFRegistration();
    XtextResourceSet set = injector.getInstance(XtextResourceSet.class);
    List<Resource> resources = new ArrayList<>();
    for (String path : args) resources.add(set.getResource(URI.createFileURI(new File(path).getAbsolutePath()), true));
    EcoreUtil.resolveAll(set);

    StringBuilder out = new StringBuilder("{\n\"issues\": [");
    IResourceValidator validator = injector.getInstance(IResourceValidator.class);
    boolean first = true;
    for (Resource resource : resources) {
      for (Issue issue : validator.validate(resource, CheckMode.ALL, CancelIndicator.NullImpl)) {
        out.append(first ? "\n" : ",\n").append("  {\"severity\": ").append(str(issue.getSeverity().name().toLowerCase()))
            .append(", \"file\": ").append(str(resource.getURI().lastSegment()))
            .append(", \"line\": ").append(issue.getLineNumber())
            .append(", \"message\": ").append(str(issue.getMessage())).append("}");
        first = false;
      }
    }
    out.append("\n],\n\"files\": [");
    first = true;
    for (Resource resource : resources) {
      if (resource.getContents().isEmpty() || !(resource.getContents().get(0) instanceof ContextMappingModel)) continue;
      out.append(first ? "\n" : ",\n");
      first = false;
      dump(out, resource.getURI().lastSegment(), (ContextMappingModel) resource.getContents().get(0));
    }
    out.append("\n],\n\"ms\": ").append(System.currentTimeMillis() - started).append("\n}");
    System.out.println("---CML-CHECK-JSON---");
    System.out.println(out);
  }

  static void dump(StringBuilder out, String file, ContextMappingModel model) {
    out.append("  {\"file\": ").append(str(file)).append(", \"domains\": [");
    int n = 0;
    for (Domain domain : model.getDomains()) {
      out.append(n++ == 0 ? "" : ", ").append("{\"name\": ").append(str(domain.getName())).append(", \"vision\": ").append(str(domain.getDomainVisionStatement())).append(", \"subdomains\": [");
      int m = 0;
      for (Subdomain subdomain : domain.getSubdomains()) {
        out.append(m++ == 0 ? "" : ", ").append("{\"name\": ").append(str(subdomain.getName())).append(", \"type\": ").append(str(subdomain.getType().getName())).append("}");
      }
      out.append("]}");
    }
    out.append("],\n   \"relationships\": [");
    ContextMap map = model.getMap();
    n = 0;
    if (map != null) {
      for (Relationship relationship : map.getRelationships()) {
        out.append(n++ == 0 ? "\n" : ",\n").append("     {\"line\": ").append(line(relationship));
        if (relationship instanceof SymmetricRelationship) {
          SymmetricRelationship r = (SymmetricRelationship) relationship;
          out.append(", \"kind\": ").append(str(r instanceof Partnership ? "partnership" : "shared-kernel"))
              .append(", \"upstream\": ").append(str(name(r.getParticipant1()))).append(", \"downstream\": ").append(str(name(r.getParticipant2())))
              .append(", \"roles\": []");
        } else {
          UpstreamDownstreamRelationship r = (UpstreamDownstreamRelationship) relationship;
          List<String> roles = new ArrayList<>();
          r.getUpstreamRoles().forEach(role -> roles.add(str(role.getName())));
          r.getDownstreamRoles().forEach(role -> roles.add(str(role.getName())));
          out.append(", \"kind\": ").append(str(r instanceof CustomerSupplierRelationship ? "customer-supplier" : "upstream-downstream"))
              .append(", \"upstream\": ").append(str(name(r.getUpstream()))).append(", \"downstream\": ").append(str(name(r.getDownstream())))
              .append(", \"roles\": [").append(String.join(", ", roles)).append("]");
        }
        out.append("}");
      }
    }
    out.append("],\n   \"contains\": [");
    n = 0;
    if (map != null) for (BoundedContext c : map.getBoundedContexts()) out.append(n++ == 0 ? "" : ", ").append(str(name(c)));
    out.append("],\n   \"contexts\": [");
    n = 0;
    for (BoundedContext context : model.getBoundedContexts()) {
      out.append(n++ == 0 ? "\n" : ",\n").append("     {\"name\": ").append(str(context.getName())).append(", \"line\": ").append(line(context))
          .append(", \"type\": ").append(str(context.getType().getName())).append(", \"vision\": ").append(str(context.getDomainVisionStatement())).append(", \"implements\": [");
      int m = 0;
      for (DomainPart part : context.getImplementedDomainParts()) out.append(m++ == 0 ? "" : ", ").append(str(part.eIsProxy() ? null : part.getName()));
      out.append("], \"aggregates\": [");
      m = 0;
      for (Aggregate aggregate : context.getAggregates()) {
        out.append(m++ == 0 ? "\n" : ",\n").append("       {\"name\": ").append(str(aggregate.getName())).append(", \"doc\": ").append(str(aggregate.getDoc())).append(", \"objects\": [");
        int k = 0;
        for (SimpleDomainObject simple : aggregate.getDomainObjects()) {
          out.append(k++ == 0 ? "\n" : ",\n").append("         {\"construct\": ").append(str(simple.eClass().getName())).append(", \"name\": ").append(str(simple.getName()))
              .append(", \"line\": ").append(line(simple)).append(", \"doc\": ").append(str(simple.getDoc()));
          if (simple instanceof DomainObject) {
            DomainObject object = (DomainObject) simple;
            EStructuralFeature feature = object.eClass().getEStructuralFeature("extends");
            EObject parent = feature == null ? null : (EObject) object.eGet(feature);
            String extended = parent != null ? name(parent) : object.getExtendsName();
            out.append(", \"hint\": ").append(str(object.getHint())).append(", \"extends\": ").append(str(extended)).append(", \"extendsLinked\": ").append(parent != null).append(", \"references\": [");
            int j = 0;
            for (Reference reference : object.getReferences()) {
              SimpleDomainObject target = reference.getDomainObjectType();
              boolean resolved = target != null && !target.eIsProxy();
              BoundedContext owner = resolved ? EcoreUtil2.getContainerOfType(target, BoundedContext.class) : null;
              out.append(j++ == 0 ? "\n" : ",\n").append("           {\"line\": ").append(line(reference)).append(", \"name\": ").append(str(reference.getName()))
                  .append(", \"type\": ").append(str(resolved ? target.getName() : null)).append(", \"linkedIn\": ").append(str(owner == null ? null : owner.getName()))
                  .append(", \"collection\": ").append(str(reference.getCollectionType().getName())).append(", \"nullable\": ").append(reference.isNullable())
                  .append(", \"required\": ").append(reference.isRequired()).append(", \"size\": ").append(str(reference.getSize()))
                  .append(", \"hint\": ").append(str(reference.getHint())).append(", \"label\": ").append(str(reference.getAssociationLabel())).append("}");
            }
            out.append("]");
          }
          out.append("}");
        }
        out.append("]}");
      }
      out.append("]}");
    }
    out.append("]}");
  }

  static String name(EObject object) {
    if (object == null || object.eIsProxy()) return null;
    EStructuralFeature feature = object.eClass().getEStructuralFeature("name");
    return feature == null ? null : (String) object.eGet(feature);
  }

  static int line(EObject object) {
    ICompositeNode node = NodeModelUtils.getNode(object);
    return node == null ? 0 : node.getStartLine();
  }

  static String str(String text) {
    if (text == null) return "null";
    StringBuilder b = new StringBuilder("\"");
    for (char c : text.toCharArray()) {
      switch (c) {
        case '"': b.append("\\\""); break;
        case '\\': b.append("\\\\"); break;
        case '\n': b.append("\\n"); break;
        case '\r': b.append("\\r"); break;
        case '\t': b.append("\\t"); break;
        default:
          if (c < 0x20) b.append(String.format("\\u%04x", (int) c));
          else b.append(c);
      }
    }
    return b.append('"').toString();
  }
}
